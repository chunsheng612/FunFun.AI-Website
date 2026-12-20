let skills = [];

export async function loadSparkSkills() {
    try {
        const catalogs = await Promise.allSettled(['spark-skills/catalog.json', 'skill-pages/catalog.json'].map(async path => {
            const response = await fetch(new URL(path, document.baseURI), { signal: AbortSignal.timeout(8000) });
            if (!response.ok) throw new Error(`Skill 目錄讀取失敗：${path}`);
            return (await response.json()).filter(row => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.skill));
        }));
        skills = catalogs.flatMap(result => {
            if (result.status === 'fulfilled') return result.value;
            console.warn('Skill 目錄暫時無法讀取', result.reason);
            return [];
        });
    } catch (error) {
        console.warn('Skill 目錄暫時無法讀取', error);
        skills = [];
    }
}

export function matchesSkillLink(skill, value) {
    if (!value) return false;
    try {
        const url = new URL(value);
        const href = url.href.replace(/\/$/, '');
        return href === skill.page_url?.replace(/\/$/, '') ||
            (skill.aliases || []).includes(href) ||
            url.pathname.includes(`/spark-skills/${skill.skill}/`);
    } catch {
        return false;
    }
}

export function mergeSparkSkills(toolMap) {
    for (const skill of skills) {
        const match = Array.from(toolMap.values()).find(data =>
            [1, 2, 3, 4].some(i => matchesSkillLink(skill, data[`url${i}`]))
        );
        const data = match || { description: skill.short_description, categories: [...(skill.categories || ['Skill 專區'])] };
        data.displayName = skill.display_name || skill.name.replace(/^FunFun\.AI[\s-]*/i, '').trim() + '-Skill';
        data.sparkSkill = skill;
        if (!data.categories.includes('Skill 專區')) data.categories.push('Skill 專區');
        if (!match) toolMap.set(`spark:${skill.skill}`, data);
    }
    return toolMap;
}

export function canCopySkillToGemini(skill) {
    return Boolean(skill.page_path);
}

export function appendSparkSkillActions(buttons, skill, openLink = url => window.location.assign(url)) {
    buttons.dataset.sparkSkill = skill.skill;
    const status = document.createElement('p');
    status.className = 'spark-install-status';
    status.setAttribute('role', 'status');
    const fallback = document.createElement('textarea');
    fallback.className = 'spark-install-fallback';
    fallback.readOnly = true;
    fallback.hidden = true;
    fallback.setAttribute('aria-label', '可手動複製的技能內容');

    function addButton(label, title, mode) {
        const wrap = document.createElement('div');
        wrap.className = 'button-wrap';
        if (mode) wrap.dataset.skillMode = mode;
        const button = document.createElement('button');
        button.type = 'button';
        button.title = title;
        const text = document.createElement('span');
        text.textContent = label;
        button.append(text);
        wrap.append(button);
        buttons.append(wrap);
        return button;
    }

    const copyButtons = [];
    function addCopyButton(label, title, getText, success, mode, note = '') {
        const button = addButton(label, title, mode);
        copyButtons.push(button);
        button.addEventListener('click', async () => {
            copyButtons.forEach(control => { control.disabled = true; });
            fallback.value = '';
            fallback.hidden = true;
            status.textContent = '正在準備複製…';
            try {
                const value = getText();
                if (typeof value === 'string') {
                    fallback.value = value;
                    await navigator.clipboard.writeText(value);
                } else if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
                    // Start the clipboard request during the click for Safari.
                    const blob = value.then(text => new Blob([text], { type: 'text/plain' }));
                    try {
                        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
                    } catch {
                        fallback.value = await value;
                        throw new Error('瀏覽器未允許自動複製。');
                    }
                } else {
                    fallback.value = await value;
                    await navigator.clipboard.writeText(fallback.value);
                }
                status.textContent = success;
            } catch (error) {
                if (fallback.value) {
                    fallback.hidden = false;
                    fallback.focus();
                    fallback.select();
                    status.textContent = '請手動複製下方已選取的內容。' + note;
                } else {
                    status.textContent = error.message || '無法讀取技能內容，請稍後再試。';
                }
            } finally {
                copyButtons.forEach(control => { control.disabled = false; });
            }
        });
    }

    if (canCopySkillToGemini(skill)) {
        addCopyButton('複製 Gemini 技能', '複製完整 SKILL.md，貼到 Gemini 建立技能',
            () => readSkillMarkdown(skill), '已複製 SKILL.md。請貼到 Gemini，請它依內容建立技能。', 'copy');
    }
    if (skill.install_command) {
        const marketplace = skill.install_type === 'marketplace';
        addCopyButton(marketplace ? '複製 Claude Code 指令' : '複製安裝指令',
            marketplace ? '複製 Claude Code 市集註冊指令' : '複製專案提供的安裝指令',
            () => skill.install_command, marketplace ? '已複製指令。請貼到 Claude Code 註冊市集。'
                : '已複製指令。請貼到終端機執行。', 'agent');
    } else if (skill.folder_url) {
        addCopyButton('複製 Agent 安裝連結', '複製 GitHub 技能資料夾連結',
            () => githubLink(skill.folder_url), '已複製技能資料夾連結。請貼到支援 Skill 的 Agent 請它安裝。', 'agent');
    }
    addButton('原始來源', '開啟原始 GitHub 專案')
        .addEventListener('click', () => openLink(githubLink(skill.repository_url)));

    if (skill.original_prompt_path) {
        const note = skill.original_prompt_origin === 'authored' ? '此Skill無提示詞，由方方老師補寫' : '';
        addCopyButton('複製提示詞', '複製提示詞全文，可直接貼到 AI 對話使用',
            () => readOriginalPrompt(skill), note ? `已複製提示詞。${note}` : '已複製原始提示詞。', undefined, note);
    }
    buttons.append(status, fallback);
}

function githubLink(value) {
    const url = new URL(value);
    if (url.origin !== 'https://github.com' || url.username || url.password) throw new Error('GitHub 來源網址格式不正確。');
    return url.href;
}

const markdownCache = new Map();
export async function readSkillMarkdown(skill) {
    const path = skill.page_path || `spark-skills/${skill.skill}/`;
    const url = new URL(path + 'SKILL.md', new URL('../../', import.meta.url));
    if (url.origin !== location.origin || !url.pathname.endsWith('/SKILL.md')) throw new Error('技能來源網址格式不正確。');
    if (!markdownCache.has(url.href)) {
        const request = fetch(url, {signal: AbortSignal.timeout(15000)})
            .then(async response => {
                if (!response.ok) throw new Error('無法讀取 SKILL.md，請稍後再試。');
                const text = await response.text();
                if (!/^---\r?\n/.test(text)) throw new Error('技能檔案格式不正確。');
                return text;
            }).catch(error => {
                markdownCache.delete(url.href);
                if (error.name === 'TimeoutError' || error.name === 'AbortError') throw new Error('讀取 SKILL.md 逾時，請再按一次重試。');
                throw error;
            });
        markdownCache.set(url.href, request);
    }
    return markdownCache.get(url.href);
}

const promptCache = new Map();
export async function readOriginalPrompt(skill) {
    if (!skill.original_prompt_path) throw new Error('此技能未提供原始 prompt。');
    const url = new URL(skill.original_prompt_path, new URL('../../', import.meta.url));
    if (url.origin !== location.origin || !url.pathname.endsWith('/original-prompt.txt')) throw new Error('原始 prompt 來源網址格式不正確。');
    if (!promptCache.has(url.href)) {
        const request = fetch(url, {signal: AbortSignal.timeout(15000)})
            .then(async response => {
                if (!response.ok) throw new Error('無法讀取原始 prompt，請稍後再試。');
                const text = await response.text();
                if (!text.trim()) throw new Error('此技能未提供原始 prompt。');
                return text;
            }).catch(error => {
                promptCache.delete(url.href);
                if (error.name === 'TimeoutError' || error.name === 'AbortError') throw new Error('讀取原始 prompt 逾時，請再按一次重試。');
                throw error;
            });
        promptCache.set(url.href, request);
    }
    return promptCache.get(url.href);
}

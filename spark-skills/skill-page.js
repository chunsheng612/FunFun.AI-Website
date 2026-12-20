import { appendSparkSkillActions, readSkillMarkdown } from '../assets/js/spark-skills.js?v=20261220-skill-catalog';
const main = document.querySelector('[data-skill-config]');
if (main) {
    const skill = JSON.parse(main.dataset.skillConfig);
    appendSparkSkillActions(main.querySelector('.actions'), skill);
    const hint = main.querySelector('.hint');
    if (hint) {
        hint.textContent = '可複製 SKILL.md 到 Gemini 建立技能，或複製 GitHub 技能資料夾連結給 Agent 安裝。也可查看原始專案，或複製提示詞貼到 AI 對話使用。';
    }
    const pre = main.querySelector('[data-skill-source] pre');
    readSkillMarkdown(skill).then(text => { pre.textContent = text; })
        .catch(error => { pre.textContent = error.message; });
}

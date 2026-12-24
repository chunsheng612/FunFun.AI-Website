// Set to false when shared Gemini chats and Canvas tools are ready to reopen.
export const GEMINI_MAINTENANCE_ENABLED = false;

function isGeminiUrl(value) {
    const url = new URL(value, document.baseURI);
    return url.protocol.match(/^https?:$/) && (
        (url.hostname === 'gemini.google.com' && /^\/share(?:\/|$)/.test(url.pathname)) ||
        url.hostname === 'share.gemini.google' ||
        (url.hostname === 'g.co' && /^\/gemini(?:\/|$)/.test(url.pathname))
    );
}

export function showGeminiMaintenance(value, linkName = '') {
    if (!GEMINI_MAINTENANCE_ENABLED || !isGeminiUrl(value) || /Gemini\s*助理/i.test(linkName)) return false;

    let dialog = document.getElementById('gemini-maintenance-dialog');
    if (!dialog) {
        dialog = document.createElement('dialog');
        dialog.id = 'gemini-maintenance-dialog';
        dialog.className = 'gemini-maintenance-dialog';
        dialog.setAttribute('aria-labelledby', 'gemini-maintenance-title');
        dialog.setAttribute('aria-describedby', 'gemini-maintenance-message');
        dialog.innerHTML = `
            <h2 id="gemini-maintenance-title">修復中</h2>
            <p id="gemini-maintenance-message">Gemini 工具目前暫停使用，請稍後再試。</p>
            <form method="dialog"><button type="submit" autofocus>確定</button></form>
        `;
        document.body.append(dialog);
    }

    if (!dialog.open) dialog.showModal();
    return true;
}

// The learning handbook also contains regular Gemini hyperlinks.
function interceptGeminiLink(event) {
    const link = event.target.closest('a[href]');
    if (link && showGeminiMaintenance(link.href)) event.preventDefault();
}
document.addEventListener('click', interceptGeminiLink);
document.addEventListener('auxclick', event => {
    if (event.button === 1) interceptGeminiLink(event);
});

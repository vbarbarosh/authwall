// What a browser's own name holds, and the word the sessions page gives
// it, tried in the page's order: Edge names Chrome too, Chrome names Safari.
const UA_BROWSER_NAMES = [
    {needle: 'edg/', name: 'Edge'},
    {needle: 'chrome', name: 'Chrome'},
    {needle: 'safari', name: 'Safari'},
    {needle: 'firefox', name: 'Firefox'},
];

// The same for the system: an iPhone names Mac OS X, Android names Linux.
const UA_SYSTEM_NAMES = [
    {needle: 'iphone', name: 'iPhone'},
    {needle: 'ipad', name: 'iPad'},
    {needle: 'android', name: 'Android'},
    {needle: 'windows', name: 'Windows'},
    {needle: 'mac os', name: 'macOS'},
    {needle: 'linux', name: 'Linux'},
];

// The browser a notice names, as the sessions page names it: "Chrome on
// Windows". The twin of browser_from_ua in design/public_html/spa.html, the same
// rules in the same words: a change to one is a change to both, so the
// account's owner reads one name in the mail and on the sessions page.
// None of the browser's own text comes out: a browser names itself as it
// likes, and a notice carried its words from Authwall's address, beside
// "If this was you, no action is needed". A name that matches nothing is
// "Browser", as on the page.
function format_mail_user_agent(ua)
{
    if (!ua || (ua === 'n/a')) {
        return 'Unknown browser';
    }
    const ua_lowercase = String(ua).toLowerCase();
    const browser = UA_BROWSER_NAMES.find(v => ua_lowercase.includes(v.needle));
    const browser_name = browser ? browser.name : 'Browser';
    const system = UA_SYSTEM_NAMES.find(v => ua_lowercase.includes(v.needle));
    return system ? `${browser_name} on ${system.name}` : browser_name;
}

module.exports = format_mail_user_agent;

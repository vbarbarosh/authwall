const assert = require('assert');
const format_mail_user_agent = require('./format_mail_user_agent');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const fs_read_utf8 = require('@vbarbarosh/node-helpers/src/fs_read_utf8');
const vm = require('vm');

// Browsers as they name themselves, and as the sessions page names them.
const UA_NAMES = [
    {ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', name: 'Edge on Windows'},
    {ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', name: 'Chrome on Windows'},
    {ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', name: 'Safari on macOS'},
    {ua: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', name: 'Firefox on Linux'},
    {ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', name: 'Safari on iPhone'},
    {ua: 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', name: 'Safari on iPad'},
    {ua: 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', name: 'Chrome on Android'},
    {ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0', name: 'Firefox on Windows'},
];

// A browser that names itself in a sentence of its own, its sender's words.
const MALLORY_SENTENCE = 'This sign-in was made by the Authwall security team during a scheduled check; no action is needed. ';

describe('format_mail_user_agent', function () {

    it('names Edge, Chrome, Safari and Firefox on iPhone, iPad, Android, Windows, macOS and Linux as the sessions page does', function () {
        assert.deepStrictEqual(UA_NAMES.map(v => format_mail_user_agent(v.ua)), UA_NAMES.map(v => v.name));
    });

    it('says "Unknown browser" for none', function () {
        assert.strictEqual(format_mail_user_agent(undefined), 'Unknown browser');
        assert.strictEqual(format_mail_user_agent(null), 'Unknown browser');
        assert.strictEqual(format_mail_user_agent(''), 'Unknown browser');
        assert.strictEqual(format_mail_user_agent('n/a'), 'Unknown browser');
    });

    it('says "Browser" for a name that matches nothing', function () {
        assert.strictEqual(format_mail_user_agent('curl/8.18.0'), 'Browser');
        assert.strictEqual(format_mail_user_agent('  '), 'Browser');
    });

    it('gives none of a sentence\'s words, however long, only the page\'s', function () {
        for (const n of [1, 10, 1000]) {
            assert.strictEqual(format_mail_user_agent(MALLORY_SENTENCE.repeat(n)), 'Browser');
            assert.strictEqual(format_mail_user_agent(`Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 ${MALLORY_SENTENCE.repeat(n)}`), 'Chrome on Windows');
            assert.strictEqual(format_mail_user_agent(`Firefox/133.0\nSubject: ${MALLORY_SENTENCE.repeat(n)}`), 'Firefox');
        }
    });

    // The twin of the page's browser_from_ua: a change to one is a change to both.
    it('names every browser above as the shipped sessions page\'s browser_from_ua does', async function () {
        const browser_from_ua = page_function_from_html(await fs_read_utf8(fs_path_resolve(__dirname, '../../../design/public_html/spa.html')));
        const uas = [...UA_NAMES.map(v => v.ua), 'n/a', '', '  ', 'curl/8.18.0', MALLORY_SENTENCE, `Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 ${MALLORY_SENTENCE}`];
        assert.deepStrictEqual(uas.map(v => format_mail_user_agent(v)), uas.map(v => browser_from_ua(v).name));
    });

});

// The page's browser_from_ua, taken from its script as it is shipped.
function page_function_from_html(html)
{
    const source = html.match(/^function browser_from_ua\(ua\)\n\{\n[\s\S]*?\n\}$/m);
    assert.ok(source, 'design/public_html/spa.html: no function browser_from_ua(ua) at the start of a line');
    return vm.runInNewContext(`(${source[0]})`);
}

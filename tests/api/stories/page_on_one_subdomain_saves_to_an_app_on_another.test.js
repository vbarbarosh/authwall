const assert = require('assert');
const config = require('../../../config');

// See page_on_one_subdomain_saves_to_an_app_on_another.md.
describe('Page on one subdomain saves to an app on another | stories', function () {

    const wiki_origin = 'http://wiki.authwall.test';

    it('answers the wiki\'s question itself, and the save goes to the app [config.cookie.domain=.authwall.test]', async function () {
        const answer = await preflight('/notes/7', wiki_origin);
        assert.strictEqual(answer.status, 204);
        assert.strictEqual(answer.body, '');
        assert.strictEqual(answer.headers.get('access-control-allow-origin'), wiki_origin);
        assert.strictEqual(answer.headers.get('access-control-allow-credentials'), 'true');
        assert.strictEqual(answer.headers.get('access-control-allow-methods'), 'PUT');
        assert.strictEqual(answer.headers.get('access-control-allow-headers'), 'content-type');
        assert.match(answer.headers.get('vary'), /\bOrigin\b/);

        await this.sign_in({username: 'ann', password: 'anns-pass-123'});
        const save = await fetch(`${config.public_url}/notes/7`, {method: 'PUT', redirect: 'manual', body: '{"text":"Call Bob"}', headers: {
            'Content-Type': 'application/json',
            'Cookie': Array.from(this.client.cookies.values()).join('; '),
            'Origin': wiki_origin,
        }});
        assert.strictEqual(save.status, 200);
        const seen = await save.json();
        assert.deepStrictEqual([seen.method, seen.url, seen.body], ['PUT', '/notes/7', '{"text":"Call Bob"}']);
    });

    it('lets nothing through for a page that does not share the sign-in, and asks the app nothing [config.cookie.domain=.authwall.test]', async function () {
        for (const origin of ['http://evil.test', 'http://authwall.test.evil.test', 'https://wiki.authwall.test', 'null']) {
            const answer = await preflight('/notes/7', origin);
            assert.strictEqual(answer.status, 204, origin);
            assert.strictEqual(answer.body, '', origin);
            assert.strictEqual(answer.headers.get('access-control-allow-origin'), null, origin);
            assert.strictEqual(answer.headers.get('access-control-allow-credentials'), null, origin);
        }
    });

    it('takes a page on its own host, on any port, and no other host, without a cookie domain', async function () {
        const own = await preflight('/notes/7', 'http://127.0.0.1:5173');
        assert.strictEqual(own.headers.get('access-control-allow-origin'), 'http://127.0.0.1:5173');
        const wiki = await preflight('/notes/7', wiki_origin);
        assert.strictEqual(wiki.headers.get('access-control-allow-origin'), null);
    });

    it('sends the save without a session, and an OPTIONS that asks nothing, to sign-in as before [config.cookie.domain=.authwall.test]', async function () {
        for (const [method, headers] of [['PUT', {'Origin': wiki_origin, 'Content-Type': 'application/json'}], ['OPTIONS', {'Origin': wiki_origin}]]) {
            const answer = await fetch(`${config.public_url}/notes/7`, {method, headers, redirect: 'manual'});
            assert.strictEqual(answer.status, 302, method);
            assert.match(answer.headers.get('location'), /^\/auth\/sign-in\?return=/, method);
        }
    });

});

// The question a browser asks before a page of the origin sends JSON with
// PUT: no cookies, as every browser sends it.
async function preflight(path, origin)
{
    const res = await fetch(`${config.public_url}${path}`, {method: 'OPTIONS', redirect: 'manual', headers: {
        'Origin': origin,
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'content-type',
    }});
    return {status: res.status, headers: res.headers, body: await res.text()};
}

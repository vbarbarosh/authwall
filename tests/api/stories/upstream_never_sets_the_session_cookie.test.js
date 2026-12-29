const assert = require('assert');
const config = require('../../../config');

// See upstream_never_sets_the_session_cookie.md.
describe('App behind Authwall never sets its session cookie | stories', function () {

    beforeEach(function () {
        config.websockets.enabled = true;
    });

    // An app page that answers with these Set-Cookie headers, in this order
    // (the echo server's pages, tests/make_echo_server.js).
    function url_from_cookies(path, cookies) {
        return `${path}?${new URLSearchParams(cookies.map(v => ['cookie', v]))}`;
    }

    // Every spelling a browser sends back as authwall.sid, and the app's own cookie.
    const app_cookies = [
        'authwall.sid=s%3Aanother-session.signature; Path=/; HttpOnly',
        'authwall.sid=planted; Path=/private; Max-Age=3600',
        ' authwall.sid =planted',
        '=authwall.sid=planted; Path=/private',
        'app=1; Path=/',
    ];

    for (const mode of ['proxy', 'direct']) {
        it(`an app page answers with Mallory's session cookie; Ann stays signed in as herself, in ${mode} mode`, async function () {
            config.upstream.mode = mode;
            await this.sign_in({username: 'mallory', password: 'pass1234'});
            const mallory_cookie = this.client.cookies.get('authwall.sid');
            this.client.cookies.clear();
            await this.sign_in({username: 'ann', password: 'pass1234'});
            const ann = await this.http_get_json('/auth/status');

            await this.http_get_json(url_from_cookies('/sets-a-cookie', [`${mallory_cookie}; Path=/; HttpOnly`]));

            const status = await this.http_get_json('/auth/status');
            assert.strictEqual(status.authenticated, true);
            assert.strictEqual(status.user_uid, ann.user_uid);
        });
    }

    it('an app page cannot sign Ann out with a broken session cookie; its own cookie reaches her browser', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});

        await this.http_get_json(url_from_cookies('/sets-a-cookie', ['authwall.sid=s%3Aanother-session.signature; Path=/; HttpOnly', 'app=1; Path=/']));

        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
        assert.strictEqual(this.client.cookies.get('app'), 'app=1');
    });

    it('no spelling of authwall.sid in an app page\'s answer reaches the browser; the app\'s own cookie does', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});

        const response = await this.client.get_json_no_redirects(url_from_cookies('/sets-a-cookie', app_cookies));

        assert.deepStrictEqual(response.headers['set-cookie'], ['app=1; Path=/']);
        // The operator learns of it, and of no cookie's value.
        const lines = this.written_logs.filter(v => v.includes('[upstream_session_cookie_dropped]'));
        assert.strictEqual(lines.length, 1);
        assert.match(lines[0], / status=200 path=\/sets-a-cookie dropped=4$/m);
        assert.doesNotMatch(lines[0], /planted|another-session/);
    });

    it('a WebSocket\'s 101 carries the app\'s own cookie only', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});
        const cookie = Array.from(this.client.cookies.values()).join('; ');

        const r = await this.ws_roundtrip(url_from_cookies('/sets-a-cookie', app_cookies), {headers: {Cookie: cookie, Origin: config.public_url}});

        assert.strictEqual(r.opened, true, r.error);
        assert.deepStrictEqual(r.set_cookie, ['app=1; Path=/']);
        assert.ok(this.written_logs.some(v => v.includes('[upstream_session_cookie_dropped] ⚠️ status=101 ')));
    });

    // The ws library writes a refusal's cookies on one line: one cookie a refusal.
    it('an app that refuses a WebSocket answers with the app\'s own cookie only', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});
        const cookie = Array.from(this.client.cookies.values()).join('; ');

        const set_cookies = [];
        for (const app_cookie of app_cookies) {
            const r = await this.ws_roundtrip(url_from_cookies('/refuses-with-a-cookie', [app_cookie]), {headers: {Cookie: cookie, Origin: config.public_url}});
            assert.strictEqual(r.status, 403);
            set_cookies.push(...r.set_cookie);
        }

        assert.deepStrictEqual(set_cookies, ['app=1; Path=/']);
        assert.strictEqual(this.written_logs.filter(v => v.includes('[upstream_session_cookie_dropped] ⚠️ status=403 ')).length, 4);
    });

});

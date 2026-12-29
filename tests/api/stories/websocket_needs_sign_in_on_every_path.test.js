const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');

// See websocket_needs_sign_in_on_every_path.md.
describe('A WebSocket needs sign-in on every path | stories', function () {

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
        config.websockets.enabled = true;
        config.public_paths = ['/lib/*'];
        config.optional_auth_paths = ['/landing/*'];
    });

    // A page of the app, as the browser asks for it: with Ann's cookie, or none.
    function page_get(path, headers = {}) {
        return axios.get(path, {baseURL: config.public_url, headers, maxRedirects: 0, validateStatus: () => true});
    }

    function browser_headers(ctx) {
        return {Cookie: Array.from(ctx.client.cookies.values()).join('; '), Origin: config.public_url};
    }

    for (const path of ['/lib/live', '/landing/live']) {
        it(`a guest gets ${path} over HTTP, and its WebSocket is refused 401`, async function () {
            const page = await page_get(path);
            assert.strictEqual(page.status, 200);
            assert.strictEqual('x-auth-user' in page.data.headers, false);

            const r = await this.ws_roundtrip(path, {headers: {Origin: config.public_url}});
            assert.strictEqual(r.opened, false);
            assert.strictEqual(r.status, 401);
            assert.strictEqual(r.upstream_headers, null);
        });
    }

    it('Ann\'s WebSocket carries her X-Auth-User on a public path and an optional one; her page on the public path carries none', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});
        const {user_uid} = await this.http_get_json('/auth/status');

        const public_page = await page_get('/lib/live', browser_headers(this));
        assert.strictEqual(public_page.status, 200);
        assert.strictEqual('x-auth-user' in public_page.data.headers, false);
        const optional_page = await page_get('/landing/live', browser_headers(this));
        assert.strictEqual(optional_page.data.headers['x-auth-user'], user_uid);

        for (const path of ['/lib/live', '/landing/live']) {
            const r = await this.ws_roundtrip(path, {headers: browser_headers(this)});
            assert.strictEqual(r.opened, true, r.error);
            assert.strictEqual(r.upstream_headers['x-auth-user'], user_uid);
        }
    });

    it('Ann\'s token opens a WebSocket on a public path and an optional one, with her X-Auth-User', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});
        const {user_uid} = await this.http_get_json('/auth/status');
        await this.mark_confirmed({reason: 'pat_create'});
        const {token} = await this.http_post_json('/auth/personal-access-tokens', {label: 'live'});

        for (const path of ['/lib/live', '/landing/live']) {
            const r = await this.ws_roundtrip(path, {token});
            assert.strictEqual(r.opened, true, r.error);
            assert.strictEqual(r.upstream_headers['x-auth-user'], user_uid);
        }
    });

});

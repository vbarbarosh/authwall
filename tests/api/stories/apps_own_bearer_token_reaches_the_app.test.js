const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');

// See apps_own_bearer_token_reaches_the_app.md.
describe('App\'s own bearer token reaches the app | stories', function () {

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
        config.websockets.enabled = true;
        config.public_paths = ['/lib/*'];
    });

    // A request as the app's own client makes it: its token, Ann's cookie if any.
    function app_request(path, headers) {
        return axios.get(path, {baseURL: config.public_url, headers, maxRedirects: 0, validateStatus: () => true});
    }

    function ann_cookie(ctx) {
        return Array.from(ctx.client.cookies.values()).join('; ');
    }

    it('a public path takes the app\'s bearer token to the app, untouched', async function () {
        const r = await app_request('/lib/api', {Authorization: 'Bearer app-token-123'});
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.data.headers.authorization, 'Bearer app-token-123');
    });

    it('Ann\'s page calls the app\'s API with the app\'s bearer token; it reaches the app as Ann', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});
        const {user_uid} = await this.http_get_json('/auth/status');

        const r = await app_request('/api/things', {Cookie: ann_cookie(this), Authorization: 'Bearer app-token-123'});

        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.data.headers['x-auth-user'], user_uid);
        assert.strictEqual(r.data.headers.authorization, 'Bearer app-token-123');
    });

    it('with no session, the app\'s bearer token on a private path is answered as no token at all', async function () {
        const with_token = await app_request('/api/things', {Authorization: 'Bearer app-token-123'});
        const without = await app_request('/api/things', {});
        assert.strictEqual(with_token.status, without.status);
        assert.strictEqual(with_token.headers.location, without.headers.location);
    });

    describe('the miss counter on: 20 misses an IP, then 429', function () {

        beforeEach(function () {
            config.rate_limiting.enabled = true;
        });

        it('the app\'s bearer tokens count as no miss; Authwall\'s own token still works after 25 of them', async function () {
            await this.sign_in({username: 'ann', password: 'pass1234'});
            await this.mark_confirmed({reason: 'pat_create'});
            const {token} = await this.http_post_json('/auth/personal-access-tokens', {label: 'cli'});

            for (let i = 0; i < 25; i++) {
                assert.strictEqual((await app_request('/lib/api', {Authorization: `Bearer app-token-${i}`})).status, 200);
            }

            const r = await app_request('/api/things', {Authorization: `Bearer ${token}`});
            assert.strictEqual(r.status, 200);
            assert.match(r.data.headers['x-auth-user'], /^awuser_/);
            assert.strictEqual(r.data.headers.authorization, undefined);
        });

    });

    it('a token of Authwall\'s form that is unknown is still refused 401', async function () {
        const r = await app_request('/api/things', {Authorization: 'Bearer awp_0000000000000000000000000000000000000000000'});
        assert.strictEqual(r.status, 401);
    });

    it('/auth/status and /auth/sidecar read Ann\'s session beside the app\'s bearer token', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});
        const headers = {Cookie: ann_cookie(this), Authorization: 'Bearer app-token-123'};

        const status = await app_request('/auth/status', headers);
        assert.strictEqual(status.data.authenticated, true);
        assert.ok(status.data.csrf_token);

        const sidecar = await app_request('/auth/sidecar', {...headers, 'X-Original-URI': '/api/things'});
        assert.strictEqual(sidecar.status, 200);
        assert.strictEqual(sidecar.headers['x-auth-user'], status.data.user_uid);
    });

    it('a WebSocket of Ann\'s page with the app\'s bearer token opens and takes it to the app', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});

        const r = await this.ws_roundtrip('/realtime', {headers: {Cookie: ann_cookie(this), Origin: config.public_url, Authorization: 'Bearer app-token-123'}});

        assert.strictEqual(r.opened, true, r.error);
        assert.match(r.upstream_headers['x-auth-user'], /^awuser_/);
        assert.strictEqual(r.upstream_headers.authorization, 'Bearer app-token-123');
    });

    it('a WebSocket with the app\'s Basic credentials opens on Ann\'s session and takes them to the app, as HTTP does', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});

        const r = await this.ws_roundtrip('/realtime', {headers: {Cookie: ann_cookie(this), Origin: config.public_url, Authorization: 'Basic dXNlcjpwYXNz'}});

        assert.strictEqual(r.opened, true, r.error);
        assert.strictEqual(r.upstream_headers.authorization, 'Basic dXNlcjpwYXNz');
    });

    it('a WebSocket with the app\'s bearer token and no session is refused, as with no token', async function () {
        const r = await this.ws_roundtrip('/realtime', {headers: {Authorization: 'Bearer app-token-123'}});

        assert.strictEqual(r.opened, false);
        assert.strictEqual(r.status, 401);
        assert.ok(this.written_logs.some(v => v.includes('[ws_upgrade_reject] reason=missing_session_cookie')));
    });

    describe('personal access tokens off', function () {

        beforeEach(function () {
            config.personal_access_tokens.enabled = false;
        });

        it('a public path takes the app\'s bearer token to the app, as before', async function () {
            const r = await app_request('/lib/api', {Authorization: 'Bearer app-token-123'});
            assert.strictEqual(r.status, 200);
            assert.strictEqual(r.data.headers.authorization, 'Bearer app-token-123');
        });

        it('a WebSocket of Ann\'s page with the app\'s bearer token opens and takes it to the app', async function () {
            await this.sign_in({username: 'ann', password: 'pass1234'});

            const r = await this.ws_roundtrip('/realtime', {headers: {Cookie: ann_cookie(this), Origin: config.public_url, Authorization: 'Bearer app-token-123'}});

            assert.strictEqual(r.opened, true, r.error);
            assert.strictEqual(r.upstream_headers.authorization, 'Bearer app-token-123');
        });

    });

});

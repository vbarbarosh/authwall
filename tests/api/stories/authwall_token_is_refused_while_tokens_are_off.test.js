const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');

// See authwall_token_is_refused_while_tokens_are_off.md.
describe('Authwall token is refused while personal access tokens are off | stories', function () {

    beforeEach(function () {
        config.personal_access_tokens.enabled = false;
        config.websockets.enabled = true;
        config.public_paths = ['/lib/*'];
    });

    // A token Ann's script kept from when tokens were on.
    const old_token = `awp_${'x'.repeat(43)}`;

    function script_request(path, headers) {
        return axios.get(path, {baseURL: config.public_url, headers, maxRedirects: 0, validateStatus: () => true});
    }

    it('it is answered 401 on a public path, a signed-in one and /auth/status; the app never sees it', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});
        const cookie = Array.from(this.client.cookies.values()).join('; ');

        for (const [path, headers] of [['/lib/api', {}], ['/api/things', {Cookie: cookie}], ['/auth/status', {Cookie: cookie}]]) {
            const r = await script_request(path, {...headers, Authorization: `Bearer ${old_token}`});
            assert.strictEqual(r.status, 401, path);
            assert.strictEqual(r.data, 'Personal access tokens are disabled', path);
        }
    });

    it('a WebSocket answers it 401 as before', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});
        const cookie = Array.from(this.client.cookies.values()).join('; ');

        const r = await this.ws_roundtrip('/realtime', {headers: {Cookie: cookie, Origin: config.public_url, Authorization: `Bearer ${old_token}`}});

        assert.strictEqual(r.status, 401);
        assert.ok(this.written_logs.some(v => v.includes('[ws_upgrade_reject] reason=personal_access_tokens_disabled')));
    });

    it('the app\'s own bearer token still reaches it', async function () {
        const r = await script_request('/lib/api', {Authorization: 'Bearer app-token-123'});
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.data.headers.authorization, 'Bearer app-token-123');
    });

});

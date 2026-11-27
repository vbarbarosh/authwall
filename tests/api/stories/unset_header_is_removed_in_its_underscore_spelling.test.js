const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');

// See unset_header_is_removed_in_its_underscore_spelling.md.
describe('Unset header is removed in its underscore spelling | stories', function () {

    beforeEach(function () {
        config.public_paths = ['/lib/*'];
        config.upstream.set_headers = [{name: 'X-Role', value: 'viewer'}];
        config.upstream.unset_headers = ['Remote-User'];
        config.personal_access_tokens.enabled = true;
        config.websockets.enabled = true;
    });

    it('Mallory\'s X_Role and Remote_User never reach the app, over HTTP or a WebSocket', async function () {
        const headers = {'X_Role': 'admin', 'Remote_User': 'admin'};

        const {data} = await axios.get(`${config.public_url}/lib/app.js`, {headers});
        assert.strictEqual(data.headers['x-role'], 'viewer');
        assert.strictEqual('x_role' in data.headers, false);
        assert.strictEqual('remote_user' in data.headers, false);

        await this.sign_in({username: 'mallory', password: 'mallorys-pass'});
        await this.mark_confirmed({reason: 'pat_create'});
        const {token} = await this.http_post_json('/auth/personal-access-tokens', {label: 'ws'});
        const ws = await this.ws_roundtrip('/realtime', {token, headers});
        assert.strictEqual(ws.opened, true, ws.error);
        assert.strictEqual(ws.upstream_headers['x-role'], 'viewer');
        assert.strictEqual('x_role' in ws.upstream_headers, false);
        assert.strictEqual('remote_user' in ws.upstream_headers, false);
    });

});

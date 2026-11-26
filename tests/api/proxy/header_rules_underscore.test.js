const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');

// A header AUTHWALL_SET_HEADERS sets leaves no client copy in the underscore
// spelling beside it, and both rules hold over a WebSocket upgrade: the app
// reads X_Role as X-Role (AW-83).
describe('proxy | the header rules in the underscore spelling', function () {

    beforeEach(function () {
        config.public_paths = ['/lib/*'];
        config.upstream.set_headers = [{name: 'X-Role', value: 'viewer'}];
        config.upstream.unset_headers = ['Remote-User'];
        config.personal_access_tokens.enabled = true;
        config.websockets.enabled = true;
    });

    it('a set X-Role drops a client X_Role', async function () {
        const r = await axios.get(`${config.public_url}/lib/app.js`, {headers: {'X_Role': 'admin'}});
        assert.strictEqual(r.data.headers['x-role'], 'viewer');
        assert.strictEqual('x_role' in r.data.headers, false);
    });

    it('a WebSocket upgrade drops a client X_Role and Remote_User', async function () {
        await this.sign_in({username: 'mocha', password: 'pass1234'});
        await this.mark_confirmed({reason: 'pat_create'});
        const {token} = await this.http_post_json('/auth/personal-access-tokens', {label: 'ws'});

        const r = await this.ws_roundtrip('/realtime', {token, headers: {'X_Role': 'admin', 'Remote_User': 'admin'}});
        assert.strictEqual(r.opened, true, r.error);
        assert.strictEqual(r.upstream_headers['x-role'], 'viewer');
        assert.strictEqual('x_role' in r.upstream_headers, false);
        assert.strictEqual('remote_user' in r.upstream_headers, false);
    });

});

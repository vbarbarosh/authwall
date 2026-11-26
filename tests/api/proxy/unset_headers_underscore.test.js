const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');

// AUTHWALL_UNSET_HEADERS drops a header in every spelling the app reads as
// that header. PHP and Apache fold "_" onto "-" (AW-83), so a client's
// Remote_User is the app's HTTP_REMOTE_USER as much as Remote-User is.
describe('proxy | an unset header in its underscore spelling', function () {

    beforeEach(function () {
        config.public_paths = ['/lib/*'];
        config.upstream.set_headers = [];
        config.upstream.unset_headers = ['Remote-User'];
    });

    it('drops a client Remote-User', async function () {
        const r = await axios.get(`${config.public_url}/lib/app.js`, {headers: {'Remote-User': 'admin'}});
        assert.strictEqual('remote-user' in r.data.headers, false);
    });

    it('drops a client Remote_User', async function () {
        const r = await axios.get(`${config.public_url}/lib/app.js`, {headers: {'Remote_User': 'admin'}});
        assert.strictEqual('remote_user' in r.data.headers, false);
    });

});

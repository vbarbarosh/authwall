const SessionStore = require('../../../src/helpers/session/SessionStore');
const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');

// See failing_sidecar_check_never_lets_a_request_through.md.
describe('Failing sidecar check never lets a request through | stories', function () {

    // Reading a session fails, as on a database gone. Undone when the test
    // ends. A store method, not a trigger: the suite runs on SQLite, MySQL
    // and PostgreSQL.
    function fail_session_reads() {
        const get = SessionStore.prototype.get;
        SessionStore.prototype.get = function (uid, callback) {
            callback(new Error('select * from `sessions` - the database is gone'));
        };
        return {[Symbol.dispose]: function () {
            SessionStore.prototype.get = get;
        }};
    }

    // The check nginx asks for /admin, with this client's cookies.
    function sidecar_check(ctx, headers) {
        const cookie = Array.from(ctx.client.cookies.values()).join('; ');
        return axios.get('/auth/sidecar', {
            baseURL: config.public_url,
            headers: {Cookie: cookie, 'X-Original-URI': '/admin', 'X-Forwarded-Proto': 'https', ...headers},
            maxRedirects: 0,
            validateStatus: () => true,
        });
    }

    it('answers Mallory\'s header with a redirect to sign-in, never a 2xx', async function () {
        await this.http_get_json('/auth/status');
        using _ = fail_session_reads();

        for (const headers of [{'X-Authwall-Landing': 'ask'}, {}]) {
            const response = await sidecar_check(this, headers);
            assert.strictEqual(response.status, 302, JSON.stringify(headers));
            assert.strictEqual(response.headers['x-auth-user'], undefined);
        }
    });

    it('admits Ann with her X-Auth-User, with the header or without', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});

        for (const headers of [{'X-Authwall-Landing': 'ask'}, {}]) {
            const response = await sidecar_check(this, headers);
            assert.strictEqual(response.status, 200, JSON.stringify(headers));
            assert.match(response.headers['x-auth-user'], /^awuser_/);
        }
    });

    it('still answers the sign-in page\'s post with its landing', async function () {
        await this.add_user({username: 'ann', password: 'pass1234'});
        const {csrf_token} = await this.http_get_json('/auth/status');

        const response = await axios.post('/auth/sign-in', {username: 'ann', password: 'pass1234', _csrf: csrf_token}, {
            baseURL: config.public_url,
            headers: {Cookie: Array.from(this.client.cookies.values()).join('; '), 'X-Authwall-Landing': 'ask', 'X-Forwarded-Proto': 'https'},
            maxRedirects: 0,
            validateStatus: () => true,
        });

        assert.strictEqual(response.status, 200);
        assert.strictEqual(typeof response.data.next, 'string');
    });

});

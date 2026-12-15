const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const db = require('../../../db');

const LONG_UA = `Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0.0.0 ${'Extension/1.0 '.repeat(250)}`;
const LONG_IP = '2001:db8::1'.repeat(10);

// See long_browser_name_keeps_its_session_and_token.md. SQLite keeps any
// length; CI runs this on MySQL and PostgreSQL, where a value over its
// column failed the write and the request with it.
describe('Long browser name keeps its session and token | stories', function () {

    it('gives Ann a session and signs her in, her browser kept in 512 characters', async function () {
        await this.add_user({username: 'ann', password: 'anns-pass-123'});
        const laptop = make_visitor({ua: LONG_UA});

        const {csrf_token} = (await laptop.request('get', '/auth/status')).data;
        assert.ok(csrf_token, 'no session was made');
        assert.deepStrictEqual(await db('sessions').pluck('ua'), [LONG_UA.slice(0, 512)]);

        const answer = await laptop.request('post', '/auth/sign-in', {username: 'ann', password: 'anns-pass-123', _csrf: csrf_token});
        assert.strictEqual(answer.headers.location, '/');
        assert.strictEqual((await laptop.request('get', '/auth/status')).data.authenticated, true);
        assert.deepStrictEqual(await db('sessions').pluck('ua'), [LONG_UA.slice(0, 512)]);
    });

    describe('with personal access tokens on', function () {

        beforeEach(function () {
            config.personal_access_tokens.enabled = true;
        });

        it('lets Ann\'s tool in with her token, its last use kept in the columns\' 45 and 512 characters', async function () {
            await this.sign_in({username: 'ann', password: 'anns-pass-123'});
            await this.mark_confirmed({reason: 'pat_create'});
            const created = await this.http_post_json('/auth/personal-access-tokens', {label: 'Backup tool'});
            const tool = make_visitor({ua: LONG_UA, address: LONG_IP, token: created.token});

            const answer = await tool.request('get', '/private');
            assert.strictEqual(answer.status, 200);
            assert.strictEqual(answer.data.echo_server, 'authwall_testing_echo_server');

            const row = await db('personal_access_tokens').first('last_used_ip', 'last_used_ua');
            assert.deepStrictEqual(row, {last_used_ip: LONG_IP.slice(0, 45), last_used_ua: LONG_UA.slice(0, 512)});
        });

    });

});

// A browser or a tool of its own: its cookies kept, its User-Agent, an
// address sent as X-Forwarded-For, which the default AUTHWALL_TRUST_PROXY
// (hops/1) takes from the loopback proxy the test client stands for, and a
// bearer token when given.
function make_visitor({ua, address = '203.0.113.1', token = null})
{
    const cookie_by_name = new Map();
    return {
        request: async function (method, url, data) {
            const headers = {'Cookie': Array.from(cookie_by_name.values()).join('; '), 'User-Agent': ua, 'X-Forwarded-For': address};
            if (token) {
                headers['Authorization'] = `Bearer ${token}`;
            }
            const answer = await axios({method, url, data, baseURL: config.public_url, maxRedirects: 0, validateStatus: () => true, headers});
            for (const set_cookie of answer.headers['set-cookie'] ?? []) {
                const pair = set_cookie.split(';')[0];
                cookie_by_name.set(pair.split('=')[0], pair);
            }
            return answer;
        },
    };
}

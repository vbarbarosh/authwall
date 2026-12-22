const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const db = require('../../../db');
const http = require('http');
const is_ipv6_loopback_here = require('../../is_ipv6_loopback_here');
const parse_trust_proxy = require('../../../src/helpers/parse/parse_trust_proxy');

// See ipv4_client_keeps_its_address_when_authwall_listens_on_ipv6.md. In a
// test named [listen=::] Authwall listens on "::", as the image does, and
// Node gives the test's client, at 127.0.0.1, as "::ffff:127.0.0.1".
describe('IPv4 client keeps its address when Authwall listens on IPv6 | stories', function () {

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
        config.upstream.mode = 'proxy';
        config.websockets.enabled = true;
    });

    it('names Ann by her IPv4 address on her pages, to the app, in the history and in the log [listen=::]', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});
        await this.mark_confirmed({reason: 'pat_create'});
        const {token} = await this.http_post_json('/auth/personal-access-tokens', {label: 'script'});
        const page = await axios.get('/notes', {baseURL: config.public_url, headers: {Authorization: `Bearer ${token}`}});
        const websocket = await this.ws_roundtrip('/live', {token});
        assert.strictEqual(page.data.headers['x-forwarded-for'], '127.0.0.1');
        assert.strictEqual(websocket.upstream_headers['x-forwarded-for'], '127.0.0.1');

        const status = await this.http_get_json('/auth/status');
        assert.deepStrictEqual(status.sessions.map(v => v.ip), ['127.0.0.1']);
        assert.deepStrictEqual(status.personal_access_tokens.map(v => v.last_used_ip), ['127.0.0.1']);

        const auth_events = await db('auth_events').select('event_type', 'ip');
        assert.ok(auth_events.some(v => v.event_type === 'sign_in'), JSON.stringify(auth_events));
        assert.deepStrictEqual(auth_events.filter(v => v.ip !== '127.0.0.1'), []);

        assert.ok(this.written_logs.some(v => v.includes('[client=127.0.0.1][ip=127.0.0.1]')));
        assert.deepStrictEqual(this.written_logs.filter(v => v.includes('::ffff:')), []);
    });

    it('names a client at an IPv6 address by it [listen=::]', async function () {
        if (!is_ipv6_loopback_here()) {
            this.skip();
        }
        await axios.get(`http://[::1]:${new URL(config.public_url).port}/auth/health`);
        assert.deepStrictEqual(clients_from_logs(this.written_logs), ['::1']);
    });

    describe('with rate limiting on', function () {

        beforeEach(function () {
            config.rate_limiting.enabled = true;
        });

        it('counts each IPv4 client on its own [listen=::]', async function () {
            for (let i = 0; i < 20; i++) {
                assert.strictEqual((await get_with_wrong_token('127.0.0.2')).status, 401);
            }
            assert.strictEqual((await get_with_wrong_token('127.0.0.2')).status, 429);
            assert.strictEqual((await get_with_wrong_token('127.0.0.1')).status, 401);
        });

    });

    for (const [value, address] of [
        ['hops/1', '203.0.113.7'],
        ['10.0.0.0/8, loopback', '203.0.113.7'],
        ['127.0.0.1', '203.0.113.7'],
        ['10.0.0.0/8', '127.0.0.1'],
        ['none', '127.0.0.1'],
    ]) {
        describe(`with AUTHWALL_TRUST_PROXY=${value}`, function () {

            beforeEach(function () {
                config.trust_proxy = parse_trust_proxy(value);
            });

            it(`takes ${address} for the client a proxy at 127.0.0.1 names 203.0.113.7 [listen=::]`, async function () {
                for (const forwarded of ['203.0.113.7', '::ffff:203.0.113.7']) {
                    await axios.get('/auth/health', {baseURL: config.public_url, headers: {'X-Forwarded-For': forwarded}});
                }
                assert.deepStrictEqual(clients_from_logs(this.written_logs), [address, address]);
            });

        });
    }

});

// The app asked with a token Authwall never gave, from this address.
function get_with_wrong_token(address)
{
    return axios.get('/notes', {
        baseURL: config.public_url,
        headers: {Authorization: 'Bearer awp_wrong'},
        httpAgent: new http.Agent({localAddress: address}),
        validateStatus: null,
    });
}

// The client each request came from, as its first line in the log names it
function clients_from_logs(written_logs)
{
    return written_logs.filter(v => v.includes('[req_begin]')).map(v => v.match(/\[client=([^\]]*)\]/)[1]);
}

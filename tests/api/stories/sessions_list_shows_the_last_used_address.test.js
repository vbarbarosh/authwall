const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');

// See sessions_list_shows_the_last_used_address.md. The page prints each
// session's address beside its last use (spa.html, the sessions view), from
// /auth/status's sessions. Ann is signed in on the test's own client too, so
// her other session is the visitor's.
describe('Sessions list shows the last-used address | stories', function () {

    it('shows the address a session was last used from', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass-123'});
        const laptop = make_visitor('203.0.113.1');
        await laptop.sign_in('ann', 'anns-pass-123');
        laptop.address = '198.51.100.7';
        await laptop.request('get', '/auth/status');
        assert.strictEqual(await other_session_ip(this), '198.51.100.7');
    });

    it('shows it after a use through the app behind Authwall', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass-123'});
        const laptop = make_visitor('203.0.113.1');
        await laptop.sign_in('ann', 'anns-pass-123');
        laptop.address = '198.51.100.7';
        const answer = await laptop.request('get', '/private/notes');
        assert.strictEqual(answer.data.echo_server, 'authwall_testing_echo_server');
        assert.strictEqual(await other_session_ip(this), '198.51.100.7');
    });

    it('shows the sign-in address while nothing else used it', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass-123'});
        const laptop = make_visitor('203.0.113.1');
        await laptop.sign_in('ann', 'anns-pass-123');
        await laptop.request('get', '/auth/status');
        assert.strictEqual(await other_session_ip(this), '203.0.113.1');
    });

    describe('with WebSockets on', function () {

        beforeEach(function () {
            config.websockets.enabled = true;
        });

        it('shows it after a live connection to the app, a WebSocket, and no page', async function () {
            await this.sign_in({username: 'ann', password: 'anns-pass-123'});
            const laptop = make_visitor('203.0.113.1');
            await laptop.sign_in('ann', 'anns-pass-123');
            laptop.address = '198.51.100.7';
            const live = await this.ws_roundtrip('/realtime', {headers: {...laptop.headers(), 'Origin': config.public_url}});
            assert.strictEqual(live.opened, true, live.error);
            assert.strictEqual(await other_session_ip(this), '198.51.100.7');
        });

        it('shows it after a gateway\'s question about a WebSocket', async function () {
            await this.sign_in({username: 'ann', password: 'anns-pass-123'});
            const laptop = make_visitor('203.0.113.1');
            await laptop.sign_in('ann', 'anns-pass-123');
            laptop.address = '198.51.100.7';
            const headers = {...laptop.headers(), 'X-Forwarded-Uri': '/realtime', 'Connection': 'Upgrade', 'Upgrade': 'websocket'};
            const answer = await axios.get('/auth/sidecar', {baseURL: config.public_url, headers});
            assert.ok(answer.headers['x-auth-user']);
            assert.strictEqual(await other_session_ip(this), '198.51.100.7');
        });

    });

    describe('with every forwarded address trusted', function () {

        beforeEach(function () {
            config.trust_proxy = true;
            config.websockets.enabled = true;
        });

        it('keeps 64 characters of an address a client writes itself', async function () {
            await this.sign_in({username: 'ann', password: 'anns-pass-123'});
            const laptop = make_visitor('x'.repeat(100));
            const answer = await laptop.sign_in('ann', 'anns-pass-123');
            assert.strictEqual(answer.headers.location, '/');
            assert.strictEqual((await laptop.request('get', '/auth/status')).data.authenticated, true);
            assert.strictEqual(await other_session_ip(this), 'x'.repeat(64));
        });

        it('keeps 64 characters of one a client writes itself on a WebSocket', async function () {
            await this.sign_in({username: 'ann', password: 'anns-pass-123'});
            const laptop = make_visitor('203.0.113.1');
            await laptop.sign_in('ann', 'anns-pass-123');
            laptop.address = 'x'.repeat(100);
            const live = await this.ws_roundtrip('/realtime', {headers: {...laptop.headers(), 'Origin': config.public_url}});
            assert.strictEqual(live.opened, true, live.error);
            assert.strictEqual(await other_session_ip(this), 'x'.repeat(64));
        });

    });

});

// A browser of its own, at an address it can change: its cookies kept, the
// address sent as X-Forwarded-For, which the default AUTHWALL_TRUST_PROXY
// (hops/1) takes from the loopback proxy the test client stands for.
function make_visitor(address)
{
    const cookie_by_name = new Map();
    return {
        address,
        headers: function () {
            return {'Cookie': Array.from(cookie_by_name.values()).join('; '), 'X-Forwarded-For': this.address};
        },
        request: async function (method, url, data) {
            const answer = await axios({method, url, data, baseURL: config.public_url, maxRedirects: 0, validateStatus: () => true, headers: this.headers()});
            for (const set_cookie of answer.headers['set-cookie'] ?? []) {
                const pair = set_cookie.split(';')[0];
                cookie_by_name.set(pair.split('=')[0], pair);
            }
            return answer;
        },
        sign_in: async function (username, password) {
            const {csrf_token} = (await this.request('get', '/auth/status')).data;
            return this.request('post', '/auth/sign-in', {username, password, _csrf: csrf_token});
        },
    };
}

// The address the sessions list shows for Ann's one other session.
async function other_session_ip(ctx)
{
    const status = await ctx.http_get_json('/auth/status');
    const sessions = status.sessions.filter(v => v.uid !== status.current_session_uid);
    assert.strictEqual(sessions.length, 1);
    return sessions[0].ip;
}

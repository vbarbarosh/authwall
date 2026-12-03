const WebSocket = require('ws');
const assert = require('assert');
const config = require('../../../config');
const create_app = require('../../../src/create_app');
const db = require('../../../db');
const http = require('http');
const net = require('net');
const nock = require('nock').default;

describe('websocket proxy', function () {

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
        config.websockets.enabled = true;
    });

    async function sign_in_with_token(_this, label = 'ws') {
        await _this.sign_in({username: 'mocha', password: 'pass1234'});
        const sess = await _this.client.get_session();
        await _this.mark_confirmed({reason: 'pat_create'});
        const created = await _this.http_post_json('/auth/personal-access-tokens', {label});
        return {token: created.token, user_uid: sess.user_uid};
    }

    it('proxies an authenticated upgrade and forwards X-Auth-User', async function () {
        const {token, user_uid} = await sign_in_with_token(this);
        const r = await this.ws_roundtrip('/realtime', {token});
        assert.strictEqual(r.opened, true);
        assert.strictEqual(r.echo, 'ping');
        assert.strictEqual(r.upstream_headers['x-auth-user'], user_uid);
    });

    it('strips the client Authorization header before the upstream', async function () {
        const {token} = await sign_in_with_token(this);
        const r = await this.ws_roundtrip('/realtime', {token});
        assert.strictEqual('authorization' in r.upstream_headers, false);
    });

    it('overwrites a client-spoofed X-Auth-User with the authenticated value', async function () {
        const {token, user_uid} = await sign_in_with_token(this);
        const r = await this.ws_roundtrip('/realtime', {token, headers: {'X-Auth-User': 'spoofed'}});
        assert.strictEqual(r.upstream_headers['x-auth-user'], user_uid);
    });

    it('rejects an upgrade with an invalid token', async function () {
        const r = await this.ws_roundtrip('/realtime', {token: 'awp_invalid'});
        assert.strictEqual(r.opened, false);
        assert.strictEqual(r.status, 401);
        assert(this.written_logs.some(v => v.includes('[ws_upgrade_reject] reason=invalid_bearer_token')));
    });

    it('rejects an upgrade without a token', async function () {
        const r = await this.ws_roundtrip('/realtime', {});
        assert.strictEqual(r.opened, false);
        assert.strictEqual(r.status, 401);
        assert(this.written_logs.some(v => {
            return v.includes('[ws_upgrade_reject] reason=missing_session_cookie')
                && v.includes('cookie=missing');
        }));
    });

    // The upgrade path must resolve the client address the way Express
    // resolves req.ip. With the default single trusted hop, a direct
    // connection's X-Forwarded-For is honored, so the bearer limiter keys on
    // the real client rather than on the shared proxy address.
    it('resolves the upgrade client IP from X-Forwarded-For', async function () {
        const r = await this.ws_roundtrip('/realtime', {headers: {'X-Forwarded-For': '203.0.113.7'}});
        assert.strictEqual(r.opened, false);
        assert.strictEqual(r.status, 401);
        assert(this.written_logs.some(v => v.includes('[ws_upgrade_reject]') && v.includes('ip=203.0.113.7')));
    });

    it('proxies a browser session cookie-authenticated upgrade and forwards X-Auth-User', async function () {
        await this.sign_in({username: 'mocha', password: 'pass1234'});
        const sess = await this.client.get_session();
        const r = await this.ws_roundtrip(`/realtime?user=${sess.user_uid}`, {
            headers: {
                Cookie: Array.from(this.client.cookies.values()).join('; '),
                Origin: config.public_url,
            },
        });
        assert.strictEqual(r.opened, true, r.error);
        assert.strictEqual(r.echo, 'ping');
        assert.strictEqual(r.upstream_headers['x-auth-user'], sess.user_uid);
        assert(this.written_logs.some(v => {
            return v.includes('[ws_upgrade]')
                && v.includes('auth=session')
                && v.includes(`requested_user="${sess.user_uid}"`)
                && v.includes(`auth_user=${sess.user_uid}`);
        }));
    });

    it('accepts browser session cookie upgrades when personal access tokens are disabled', async function () {
        config.personal_access_tokens.enabled = false;
        await this.sign_in({username: 'mocha', password: 'pass1234'});
        const sess = await this.client.get_session();
        const r = await this.ws_roundtrip('/realtime', {
            headers: {
                Cookie: Array.from(this.client.cookies.values()).join('; '),
                Origin: config.public_url,
            },
        });
        assert.strictEqual(r.opened, true, r.error);
        assert.strictEqual(r.echo, 'ping');
        assert.strictEqual(r.upstream_headers['x-auth-user'], sess.user_uid);
    });

    it('rejects browser session cookie upgrades with a missing Origin header', async function () {
        await this.sign_in({username: 'mocha', password: 'pass1234'});
        const r = await this.ws_roundtrip('/realtime', {
            headers: {
                Cookie: Array.from(this.client.cookies.values()).join('; '),
            },
        });
        assert.strictEqual(r.opened, false);
        assert.strictEqual(r.status, 401);
        assert(this.written_logs.some(v => {
            return v.includes('[ws_upgrade_reject] reason=missing_origin_header')
                && v.includes('cookie=session_cookie_present')
                && v.includes('origin=missing');
        }));
    });

    it('rejects browser session cookie upgrades with an invalid Origin header', async function () {
        await this.sign_in({username: 'mocha', password: 'pass1234'});
        const r = await this.ws_roundtrip('/realtime', {
            headers: {
                Cookie: Array.from(this.client.cookies.values()).join('; '),
                Origin: 'not a url',
            },
        });
        assert.strictEqual(r.opened, false);
        assert.strictEqual(r.status, 401);
        assert(this.written_logs.some(v => {
            return v.includes('[ws_upgrade_reject] reason=invalid_origin_header')
                && v.includes('cookie=session_cookie_present')
                && v.includes('origin_value="not a url"');
        }));
    });

    it('rejects browser session cookie upgrades from a different Origin', async function () {
        await this.sign_in({username: 'mocha', password: 'pass1234'});
        const expected_origin = new URL(config.public_url).origin;
        const r = await this.ws_roundtrip('/realtime', {
            headers: {
                Cookie: Array.from(this.client.cookies.values()).join('; '),
                Origin: 'https://evil.test',
            },
        });
        assert.strictEqual(r.opened, false);
        assert.strictEqual(r.status, 401);
        assert(this.written_logs.some(v => {
            return v.includes('[ws_upgrade_reject] reason=origin_mismatch')
                && v.includes('cookie=session_cookie_present')
                && v.includes(`origin_expected=${JSON.stringify(expected_origin)}`)
                && v.includes('origin_actual="https://evil.test"');
        }));
    });

    it('logs malformed session cookies on rejected browser-style upgrades', async function () {
        const r = await this.ws_roundtrip('/realtime?user=someone', {
            headers: {
                Cookie: 'authwall.sid=not-signed',
                Origin: config.public_url,
            },
        });
        assert.strictEqual(r.opened, false);
        assert.strictEqual(r.status, 401);
        assert(this.written_logs.some(v => {
            return v.includes('[ws_upgrade_reject] reason=session_cookie_unsigned')
                && v.includes('cookie=session_cookie_unsigned')
                && v.includes('requested_user="someone"');
        }));
    });

    it('logs bad session cookie signatures on rejected browser-style upgrades', async function () {
        const r = await this.ws_roundtrip('/realtime', {
            headers: {
                Cookie: 'authwall.sid=s%3Aaw_sess_bad.bad-signature',
                Origin: config.public_url,
            },
        });
        assert.strictEqual(r.opened, false);
        assert.strictEqual(r.status, 401);
        assert(this.written_logs.some(v => {
            return v.includes('[ws_upgrade_reject] reason=session_cookie_bad_signature')
                && v.includes('cookie=session_cookie_present');
        }));
    });

    // AW-30: a client reset while the upgrade awaits its authentication used
    // to reach a socket with no 'error' listener and end the process.
    it('survives a client that resets its socket while the upgrade is authenticated', async function () {
        const token = 'awp_invalid';
        const app = await create_app();
        const server = http.createServer(app);
        const upgraded = [];
        server.on('upgrade', function (req, socket) {
            upgraded.push(socket);
            queueMicrotask(() => socket.emit('error', Object.assign(new Error('read ECONNRESET'), {code: 'ECONNRESET'})));
        });
        app.setup_server(server);
        await new Promise(v => server.listen(0, '127.0.0.1', v));
        const {port} = server.address();
        try {
            const client = net.connect(port, '127.0.0.1');
            client.on('error', () => null);
            client.write(['GET /realtime HTTP/1.1', `Host: 127.0.0.1:${port}`, 'Connection: Upgrade', 'Upgrade: websocket', 'Sec-WebSocket-Version: 13', 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==', `Authorization: Bearer ${token}`, '', ''].join('\r\n'));
            await new Promise(v => setTimeout(v, 300));
            client.destroy();

            const status = await new Promise(function (resolve, reject) {
                http.get({host: '127.0.0.1', port, path: '/auth/status'}, v => resolve(v.statusCode)).on('error', reject);
            });
            assert.strictEqual(status, 200);
        }
        finally {
            for (const socket of upgraded) {
                socket.destroy();
            }
            server.closeAllConnections();
            await new Promise(v => server.close(v));
        }
    });

    // AW-121: an upgrade carrying Expect left the upstream request with no
    // 'error' listener, and an upstream that dropped it ended the process.
    it('answers an upgrade with Expect that the upstream drops unanswered, and lives on', async function () {
        const {token} = await sign_in_with_token(this);
        // As nginx, Go or gunicorn do with a connection that stays idle.
        const dropping = net.createServer(function (socket) {
            socket.on('error', () => null);
            setTimeout(() => socket.destroy(), 100);
        });
        await new Promise(v => dropping.listen(0, '127.0.0.1', v));
        config.upstream.url = `http://127.0.0.1:${dropping.address().port}`;

        const app = await create_app();
        const server = http.createServer(app);
        app.setup_server(server);
        await new Promise(v => server.listen(0, '127.0.0.1', v));
        const {port} = server.address();
        // nock, loaded by other files of the suite, stands between Authwall and
        // its upstream; through it a dropped connection never comes back as an
        // error. Production has no such layer.
        nock.restore();
        try {
            const client = net.connect(port, '127.0.0.1');
            client.on('error', () => null);
            client.write(['GET /realtime HTTP/1.1', `Host: 127.0.0.1:${port}`, 'Connection: Upgrade', 'Upgrade: websocket', 'Sec-WebSocket-Version: 13', 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==', `Authorization: Bearer ${token}`, 'Expect: 100-continue', '', ''].join('\r\n'));
            let answer = '';
            client.on('data', v => answer += v);
            await new Promise(v => client.on('close', v));
            assert.strictEqual(answer, 'HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');

            assert.ok(this.written_logs.some(v => v.includes('[error_handler]') && v.includes('Upstream service unavailable') && v.includes('"cause"')), 'the drop reached error_handler, with its cause');
            const status = await new Promise(function (resolve, reject) {
                http.get({host: '127.0.0.1', port, path: '/auth/status'}, v => resolve(v.statusCode)).on('error', reject);
            });
            assert.strictEqual(status, 200);
        }
        finally {
            nock.activate();
            server.closeAllConnections();
            await new Promise(v => server.close(v));
            await new Promise(v => dropping.close(v));
        }
    });

    it('rejects an upgrade on an /auth path', async function () {
        const {token} = await sign_in_with_token(this);
        const r = await this.ws_roundtrip('/auth/anything', {token});
        assert.strictEqual(r.opened, false);
        assert.strictEqual(r.status, 404);
    });

    it('handles several concurrent connections sharing one PAT', async function () {
        const {token, user_uid} = await sign_in_with_token(this);
        const results = await Promise.all(Array.from({length: 5}, () => this.ws_roundtrip('/realtime', {token})));
        for (const r of results) {
            assert.strictEqual(r.opened, true, r.error);
            assert.strictEqual(r.echo, 'ping');
            assert.strictEqual(r.upstream_headers['x-auth-user'], user_uid);
        }
    });

    // Regression: with `ws: true` on the proxy, http-proxy-middleware self-subscribes
    // to the server 'upgrade' event on the first proxied HTTP request. From then on
    // Authwall's authenticated proxy.upgrade() is a no-op and the library's own
    // unauthenticated listener forwards upgrades without X-Auth-User — so every
    // WebSocket opened after the first HTTP request breaks at the upstream.
    it('keeps authenticating upgrades after a normal HTTP request flows through the proxy', async function () {
        const {token, user_uid} = await sign_in_with_token(this);

        // Works before any HTTP traffic.
        const before = await this.ws_roundtrip('/realtime', {token});
        assert.strictEqual(before.upstream_headers['x-auth-user'], user_uid);

        // A normal HTTP request through the proxy (would flip wsInternalSubscribed if ws:true).
        const http_res = await this.http_get_json('/some/page');
        assert.partialDeepStrictEqual(http_res, {echo_server: 'authwall_testing_echo_server'});

        // A later upgrade must still be authenticated and carry X-Auth-User.
        const after = await this.ws_roundtrip('/realtime', {token});
        assert.strictEqual(after.opened, true, after.error);
        assert.strictEqual(after.echo, 'ping');
        assert.strictEqual(after.upstream_headers['x-auth-user'], user_uid);

        // ...and an invalid token after the HTTP request must still be rejected (no auth bypass).
        const bad = await this.ws_roundtrip('/realtime', {token: 'awp_invalid'});
        assert.strictEqual(bad.opened, false);
        assert.strictEqual(bad.status, 401);
    });

    // M-04: an open WebSocket ends with the credential it was opened with.
    describe('revocation', function () {

        beforeEach(function () {
            config.websockets.recheck_seconds = 0.5;
        });

        // A WebSocket held open through the proxy; `closed` settles when either side closes it.
        async function open_ws(headers) {
            const socket = new WebSocket(config.public_url.replace(/^http/, 'ws') + '/realtime', {headers});
            const closed = new Promise(v => socket.on('close', v));
            await new Promise(function (resolve, reject) {
                socket.on('message', v => (JSON.parse(v.toString()).type === 'upstream_open') && resolve());
                socket.on('error', reject);
            });
            return {socket, closed};
        }

        function closes_within(ws, ms) {
            return Promise.race([ws.closed.then(() => true), new Promise(v => setTimeout(v, ms, false))]);
        }

        async function end_ws(ws) {
            ws.socket.terminate();
            await ws.closed;
        }

        function session_headers(client) {
            return {Cookie: Array.from(client.cookies.values()).join('; '), Origin: config.public_url};
        }

        it('closes a token\'s WebSocket when the token is revoked', async function () {
            await this.sign_in({username: 'mocha', password: 'pass1234'});
            await this.mark_confirmed({reason: 'pat_create'});
            const created = await this.http_post_json('/auth/personal-access-tokens', {label: 'ws'});
            const ws = await open_ws({Authorization: `Bearer ${created.token}`});
            try {
                await this.http_post_json('/auth/personal-access-tokens/revoke', {uid: created.personal_access_token.uid});
                assert.strictEqual(await closes_within(ws, 2000), true);
            }
            finally {
                await end_ws(ws);
            }
        });

        it('closes a session\'s WebSocket on sign-out', async function () {
            await this.sign_in({username: 'mocha', password: 'pass1234'});
            const ws = await open_ws(session_headers(this.client));
            try {
                await this.http_post_json('/auth/sign-out');
                assert.strictEqual(await closes_within(ws, 2000), true);
            }
            finally {
                await end_ws(ws);
            }
        });

        it('closes a session\'s WebSocket when another session revokes it', async function () {
            await this.sign_in({username: 'mocha', password: 'pass1234'});
            const first = (await this.http_get_json('/auth/status')).current_session_uid;
            const ws = await open_ws(session_headers(this.client));
            try {
                this.client.cookies.clear();
                await this.http_post_json('/auth/sign-in', {username: 'mocha', password: 'pass1234'});
                await this.http_post_json('/auth/sessions/revoke', {uid: first});
                assert.strictEqual(await closes_within(ws, 2000), true);
            }
            finally {
                await end_ws(ws);
            }
        });

        it('closes a WebSocket whose session is deleted outside Authwall, within the lease', async function () {
            await this.sign_in({username: 'mocha', password: 'pass1234'});
            const uid = (await this.http_get_json('/auth/status')).current_session_uid;
            const ws = await open_ws(session_headers(this.client));
            try {
                await db('sessions').where({uid}).del();
                assert.strictEqual(await closes_within(ws, 2000), true);
            }
            finally {
                await end_ws(ws);
            }
        });

        it('keeps a WebSocket open while its credential stands', async function () {
            await this.sign_in({username: 'mocha', password: 'pass1234'});
            const ws = await open_ws(session_headers(this.client));
            try {
                await this.http_get_json('/auth/status');
                assert.strictEqual(await closes_within(ws, 1500), false);
            }
            finally {
                await end_ws(ws);
            }
        });

    });

});

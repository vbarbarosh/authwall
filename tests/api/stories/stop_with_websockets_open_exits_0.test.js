const WebSocket = require('ws');
const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const http = require('http');
const net = require('net');
const nock = require('nock').default;
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');

// See stop_with_websockets_open_exits_0.md. A stop (SIGTERM, as docker
// stop sends) while Ann's page holds two WebSockets open through Authwall
// to an app that keeps them open.
describe('Stop with WebSockets open exits 0 | stories', function () {

    this.timeout(30000);

    let app;
    let app_sockets;
    beforeEach(async function () {
        app_sockets = [];
        app = http.createServer(function (req, res) {
            // An answer that never ends, as an event stream's
            res.writeHead(200, {'Content-Type': 'text/event-stream'});
            res.write('data: hello\n\n');
        });
        const wss = new WebSocket.WebSocketServer({server: app});
        wss.on('connection', function (socket) {
            app_sockets.push({closed: new Promise(v => socket.once('close', v))});
        });
        await promisify(v => app.listen(0, '127.0.0.1', v));
    });
    afterEach(async function () {
        app.closeAllConnections();
        await promisify(v => app.close(v));
    });

    it('closes the sockets at once, at both ends, and exits 0', async function () {
        await using authwall = await start_authwall(app.address().port);
        const cookie = await sign_in(authwall.url);
        const sockets = [await ws_open(authwall.url, cookie), await ws_open(authwall.url, cookie)];
        assert.strictEqual(app_sockets.length, 2);

        const time0 = Date.now();
        authwall.child.kill('SIGTERM');
        const code = await Promise.race([authwall.exited, new Promise(v => setTimeout(() => v('still running'), 12000))]);
        const output = authwall.output();
        assert.strictEqual(code, 0, output.slice(-800));
        assert.ok(Date.now() - time0 < 3000, `${Date.now() - time0} ms\n${output.slice(-800)}`);
        assert.ok(output.includes('[express_run] closed'), output.slice(-800));
        await Promise.all(sockets.map(v => v.closed));
        await Promise.all(app_sockets.map(v => v.closed));
    });

    it('lets in no WebSocket asked for once the stop began', async function () {
        await using authwall = await start_authwall(app.address().port);
        const cookie = await sign_in(authwall.url);
        const {port} = new URL(authwall.url);
        // nock, loaded by other files of the suite, stands in for the
        // connection until the request is whole, and only then connects:
        // after the stop, refused. Production has no such layer.
        nock.restore();
        try {
            const socket = net.connect(port, '127.0.0.1');
            await new Promise(v => socket.once('connect', v));
            const answer = [];
            socket.on('data', v => answer.push(v));
            const ended = new Promise(v => socket.once('close', v));
            socket.write(`GET /live HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nCookie: ${cookie}\r\nOrigin: ${authwall.url}\r\n`);
            await new Promise(v => setTimeout(v, 200));

            authwall.child.kill('SIGTERM');
            await new Promise(v => setTimeout(v, 200));
            socket.write('Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n');
            await ended;
            const code = await Promise.race([authwall.exited, new Promise(v => setTimeout(() => v('still running'), 12000))]);
            assert.strictEqual(Buffer.concat(answer).toString(), '');
            assert.strictEqual(app_sockets.length, 0);
            assert.strictEqual(code, 0, authwall.output().slice(-800));
        }
        finally {
            nock.activate();
        }
    });

    it('cuts an answer that never ends once the grace is over, and exits 0', async function () {
        await using authwall = await start_authwall(app.address().port);
        const cookie = await sign_in(authwall.url);
        const response = await fetch(`${authwall.url}/events`, {headers: {Cookie: cookie}});
        const reader = response.body.getReader();
        assert.strictEqual(response.status, 200);
        assert.match(new TextDecoder().decode((await reader.read()).value), /hello/);

        const time0 = Date.now();
        authwall.child.kill('SIGTERM');
        const code = await Promise.race([authwall.exited, new Promise(v => setTimeout(() => v('still running'), 12000))]);
        const output = authwall.output();
        assert.strictEqual(code, 0, output.slice(-800));
        assert.ok(Date.now() - time0 < 7000, `${Date.now() - time0} ms`);
        assert.ok(output.includes('[express_run] closed'), output.slice(-800));
        await assert.rejects(reader.read());
    });

});

// Authwall in front of the app on this port, WebSockets on, with Ann
async function start_authwall(upstream_port)
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-stop-ws-'));
    const port = await find_free_port();
    const url = `http://127.0.0.1:${port}`;
    const env = {
        AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`,
        AUTHWALL_LOGGER: 'stdout',
        AUTHWALL_SECRET: 'a'.repeat(32),
        AUTHWALL_SEED: 'ann:pass1234',
        AUTHWALL_PUBLIC_URL: url,
        AUTHWALL_UPSTREAM_URL: `http://127.0.0.1:${upstream_port}`,
        AUTHWALL_WEBSOCKETS: 'on',
        LISTEN: '127.0.0.1',
        PORT: String(port),
    };
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}});
    const chunks = [];
    child.stdout.on('data', v => chunks.push(v));
    child.stderr.on('data', v => chunks.push(v));
    const exited = new Promise(v => child.once('exit', v));
    await health_wait(`${url}/auth/health`);
    return {
        url,
        child,
        exited,
        output: () => Buffer.concat(chunks).toString(),
        [Symbol.asyncDispose]: async function () {
            if (child.exitCode === null) {
                child.kill('SIGKILL');
                await exited;
            }
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
}

// Ann's session cookie, once signed in
async function sign_in(url)
{
    const status = await fetch(`${url}/auth/status`);
    const {csrf_token} = await status.json();
    const cookie = status.headers.getSetCookie().map(v => v.split(';')[0]).join('; ');
    const signed_in = await fetch(`${url}/auth/sign-in`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Cookie: cookie},
        body: JSON.stringify({username: 'ann', password: 'pass1234', _csrf: csrf_token}),
        redirect: 'manual',
    });
    return signed_in.headers.getSetCookie().map(v => v.split(';')[0]).join('; ') || cookie;
}

// A WebSocket of Ann's page, open: `closed` settles once it closes
async function ws_open(url, cookie)
{
    const socket = new WebSocket(`${url.replace('http:', 'ws:')}/live`, {headers: {Cookie: cookie, Origin: url}});
    socket.on('error', () => {});
    const closed = new Promise(v => socket.once('close', v));
    await new Promise(function (resolve, reject) {
        socket.once('open', resolve);
        socket.once('unexpected-response', (req, res) => reject(new Error(`upgrade answered ${res.statusCode}`)));
    });
    return {socket, closed};
}

async function health_wait(url)
{
    for (let i = 0; i < 100; i++) {
        const response = await fetch(url).catch(() => null);
        if (response?.status === 200) {
            return;
        }
        await new Promise(v => setTimeout(v, 100));
    }
    throw new Error(`${url} did not answer 200`);
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

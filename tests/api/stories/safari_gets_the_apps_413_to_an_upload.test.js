const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');
const UPLOAD_SIZE = 5*1024*1024;

// See safari_gets_the_apps_413_to_an_upload.md; the browsers' part is
// tests/playwright/early-413-reaches-every-browser.spec.js.
describe('Safari gets the app\'s 413 to an upload | stories', function () {

    this.timeout(30000);

    it('keeps Bea\'s connection open after the app\'s 413 with Connection: close', async function () {
        await using app = await start_app(function (req, res) {
            if (req.method === 'POST') {
                res.writeHead(413, {'content-type': 'text/plain', connection: 'close'});
                res.end('too big');
                return;
            }
            res.end('ok');
        });
        await using authwall = await start_authwall(app.port);
        const agent = new http.Agent({keepAlive: true, maxSockets: 1});
        const refused = await send(agent, authwall.port, 'POST', Buffer.alloc(UPLOAD_SIZE));
        const next = await send(agent, authwall.port, 'GET');
        agent.destroy();
        assert.deepStrictEqual([refused.status, refused.body, refused.headers.connection], [413, 'too big', 'keep-alive']);
        assert.deepStrictEqual([next.status, next.body, next.reused], [200, 'ok', true]);
    });

    it('drops the app\'s Keep-Alive and the headers its Connection names', async function () {
        await using app = await start_app(function (req, res) {
            res.writeHead(200, {'connection': 'close, x-hop', 'keep-alive': 'timeout=99', 'x-hop': '1', 'x-end': '1'});
            res.end('ok');
        });
        await using authwall = await start_authwall(app.port);
        const agent = new http.Agent({keepAlive: true});
        const answer = await send(agent, authwall.port, 'GET');
        agent.destroy();
        assert.strictEqual(answer.headers['x-end'], '1');
        assert.strictEqual(answer.headers['x-hop'], undefined);
        assert.notStrictEqual(answer.headers['keep-alive'], 'timeout=99');
        assert.strictEqual(answer.headers.connection, 'keep-alive');
    });

    it('closes Bea\'s connection when her own request asks so', async function () {
        await using app = await start_app(function (req, res) {
            res.end('ok');
        });
        await using authwall = await start_authwall(app.port);
        const answer = await send(new http.Agent(), authwall.port, 'GET', null, {connection: 'close'});
        assert.strictEqual(answer.headers.connection, 'close');
    });

});

// The app behind Authwall, answering with this handler on a free port.
async function start_app(handler)
{
    const server = http.createServer(handler);
    await promisify(v => server.listen(0, '127.0.0.1', v));
    return {
        port: server.address().port,
        [Symbol.asyncDispose]: async function () {
            server.closeAllConnections();
            await promisify(v => server.close(v));
        },
    };
}

// Authwall in front of the app on this port, its /upload/* public, once its
// health check answers.
async function start_authwall(upstream_port)
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-safari-'));
    const port = await find_free_port();
    const env = {
        AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`,
        AUTHWALL_LOGGER: 'stdout',
        AUTHWALL_SECRET: 'a'.repeat(32),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`,
        AUTHWALL_UPSTREAM_URL: `http://127.0.0.1:${upstream_port}`,
        AUTHWALL_PUBLIC_PATHS: '/upload/*',
        LISTEN: '127.0.0.1',
        PORT: String(port),
    };
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: 'ignore'});
    const ended = new Promise(v => child.on('close', v));
    const out = {
        port,
        [Symbol.asyncDispose]: async function () {
            if (child.exitCode === null) {
                child.kill('SIGKILL');
            }
            await ended;
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
    if (!await health_wait(`http://127.0.0.1:${port}/auth/health`, child)) {
        await out[Symbol.asyncDispose]();
        throw new Error('Authwall did not start');
    }
    return out;
}

// A request to /upload/photo through this agent: the answer's status, body
// and headers, and whether it went on a connection used before.
function send(agent, port, method, body = null, headers = {})
{
    return new Promise(function (resolve, reject) {
        const req = http.request({agent, host: '127.0.0.1', port, method, path: '/upload/photo', headers: {...headers, ...(body ? {'content-length': String(body.length)} : {})}}, function (res) {
            const chunks = [];
            res.on('data', v => chunks.push(v));
            res.on('end', () => resolve({status: res.statusCode, body: Buffer.concat(chunks).toString(), headers: res.headers, reused: req.reusedSocket}));
        });
        req.on('error', reject);
        req.end(body ?? undefined);
    });
}

// True once the health check answers 200; false once the process has exited.
async function health_wait(url, child)
{
    for (let i = 0; i < 300; i++) {
        const response = await fetch(url).catch(() => null);
        if (response?.status === 200) {
            return true;
        }
        if (child.exitCode !== null) {
            return false;
        }
        await new Promise(v => setTimeout(v, 100));
    }
    return false;
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

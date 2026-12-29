const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const hold_port = require('../../hold_port');
const http = require('http');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');
const timers = require('timers/promises');
const wait_for_authwall_ready = require('../../wait_for_authwall_ready');

const ROOT = path.resolve(__dirname, '../../..');

// The least a server that counts in whole seconds waits before it closes an
// idle connection.
const APP_IDLE_MS = 1000;

// Longer than Node's own five seconds, and the one it adds.
const PROXY_IDLE_MS = 6500;

// See request_sent_as_an_idle_connection_closes_is_not_lost.md.
describe('Request sent as an idle connection closes is not lost | stories', function () {

    this.timeout(30000);

    it('reaches the app, a page and a form alike [concurrent]', async function () {
        await using app = await start_app((req, res) => res.end('the app'));
        await using authwall = await start_authwall(app.port);
        const first = await Promise.all([ask(authwall.port, 'GET'), ask(authwall.port, 'GET')]);
        await timers.setTimeout(APP_IDLE_MS);
        const second = await Promise.all([ask(authwall.port, 'GET'), ask(authwall.port, 'POST')]);
        assert.deepStrictEqual([...first, ...second], Array(4).fill({status: 200, body: 'the app', reused: false}));
        assert.strictEqual(app.lost(), 0);
    });

    it('waits for an answer longer than that, and for a stream that stands still [concurrent]', async function () {
        await using app = await start_app(function (req, res) {
            if (req.method === 'GET') {
                res.write('the ');
            }
            setTimeout(() => res.end((req.method === 'GET') ? 'app' : 'the app'), APP_IDLE_MS);
        });
        await using authwall = await start_authwall(app.port);
        const answers = await Promise.all([ask(authwall.port, 'GET'), ask(authwall.port, 'POST')]);
        assert.deepStrictEqual(answers, Array(2).fill({status: 200, body: 'the app', reused: false}));
    });

    it('is answered on a connection a proxy in front kept idle [concurrent]', async function () {
        await using app = await start_app((req, res) => res.end('the app'));
        await using authwall = await start_authwall(app.port);
        const agent = new http.Agent({keepAlive: true, maxSockets: 1});
        const first = await ask(authwall.port, 'GET', agent);
        await timers.setTimeout(PROXY_IDLE_MS);
        const second = await ask(authwall.port, 'POST', agent);
        agent.destroy();
        assert.deepStrictEqual(first, {status: 200, body: 'the app', reused: false});
        assert.deepStrictEqual(second, {status: 200, body: 'the app', reused: true});
    });

});

// The app behind Authwall, on a free port. It closes a connection nothing
// came on for APP_IDLE_MS, and a request that comes on one just then is lost,
// as it is with a real server: closed unread, whatever it asked.
async function start_app(handler)
{
    let lost = 0;

    const idle_since_by_socket = new Map();
    const server = http.createServer(function (req, res) {
        const idle_since = idle_since_by_socket.get(req.socket);
        if (idle_since && (Date.now() - idle_since >= APP_IDLE_MS)) {
            lost++;
            req.socket.destroy();
            return;
        }
        res.on('finish', () => idle_since_by_socket.set(req.socket, Date.now()));
        handler(req, res);
    });
    server.keepAliveTimeout = 0;
    await promisify(v => server.listen(0, '127.0.0.1', v));
    return {
        port: server.address().port,
        lost: () => lost,
        [Symbol.asyncDispose]: async function () {
            server.closeAllConnections();
            await promisify(v => server.close(v));
        },
    };
}

async function start_authwall(upstream_port)
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-idle-'));
    const port = await hold_port();
    const env = {
        AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`,
        AUTHWALL_LOGGER: 'stdout',
        AUTHWALL_SECRET: 'a'.repeat(32),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`,
        AUTHWALL_UPSTREAM_URL: `http://127.0.0.1:${upstream_port}`,
        AUTHWALL_PUBLIC_PATHS: '/report',
        LISTEN: '127.0.0.1',
        PORT: String(port),
    };
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}});
    const chunks = [];
    child.stdout.on('data', v => chunks.push(v));
    child.stderr.on('data', v => chunks.push(v));
    const ended = new Promise(v => child.on('close', v));
    const out = {
        port,
        output: () => Buffer.concat(chunks).toString(),
        [Symbol.asyncDispose]: async function () {
            if (child.exitCode === null) {
                child.kill('SIGKILL');
            }
            await ended;
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
    if (!await wait_for_authwall_ready(child)) {
        await out[Symbol.asyncDispose]();
        throw new Error(`Authwall did not start: ${out.output().slice(-600)}`);
    }
    return out;
}

// One request to the app's public /report: the answer's status and body, and
// whether it went on a connection used before.
function ask(port, method, agent = false)
{
    return new Promise(function (resolve, reject) {
        const req = http.request({host: '127.0.0.1', port, method, path: '/report', agent}, function (res) {
            const chunks = [];
            res.on('data', v => chunks.push(v));
            res.on('end', () => resolve({status: res.statusCode, body: Buffer.concat(chunks).toString(), reused: req.reusedSocket}));
        });
        req.on('error', reject);
        req.end((method === 'POST') ? 'rows=3' : '');
    });
}

const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');

// See stop_exits_0_while_sentry_does_not_answer.md.
describe('Stop exits 0 while Sentry does not answer | stories', function () {

    this.timeout(30000);

    let dir;
    let sockets;
    beforeEach(async function () {
        dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-sentry-stop-'));
        sockets = [];
    });
    afterEach(async function () {
        for (const v of sockets) {
            v.destroy();
        }
        await fs.rm(dir, {recursive: true, force: true});
    });

    it('exits 0 within three seconds when Sentry takes the connection and never answers', async function () {
        const sentry = net.createServer(v => sockets.push(v.on('data', () => {})));
        const {code, ms} = await start_and_stop(sentry, dir);
        assert.strictEqual(code, 0, `exit ${code} after ${ms}ms`);
        assert.ok(ms < 4000, `the stop took ${ms}ms`);
    });

    it('exits 0 at once when Sentry answers', async function () {
        const sentry = http.createServer((req, res) => req.resume().on('end', () => res.end('{}')));
        const {code, ms} = await start_and_stop(sentry, dir);
        assert.strictEqual(code, 0, `exit ${code} after ${ms}ms`);
        assert.ok(ms < 1000, `the stop took ${ms}ms`);
    });

});

// Authwall started with Sentry at `sentry`, asked once, then stopped with
// SIGTERM: its exit code and how long the stop took
async function start_and_stop(sentry, dir)
{
    await promisify(v => sentry.listen(0, '127.0.0.1', v));
    const port = await find_free_port();
    const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`, AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:9', AUTHWALL_SENTRY_DSN: `http://key@127.0.0.1:${sentry.address().port}/1`};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: 'ignore'});
    const exited = new Promise(v => child.once('exit', v));
    try {
        await health_wait(`http://127.0.0.1:${port}/auth/health`);
        const t = Date.now();
        child.kill('SIGTERM');
        const code = await Promise.race([exited, new Promise(v => setTimeout(() => v('still running'), 12000))]);
        return {code, ms: Date.now() - t};
    }
    finally {
        child.kill('SIGKILL');
        sentry.close();
    }
}

async function health_wait(url)
{
    for (let i = 0; i < 100; ++i) {
        const response = await fetch(url).catch(() => null);
        if (response?.status === 200) {
            return;
        }
        await new Promise(v => setTimeout(v, 100));
    }
    throw new Error('Authwall did not start');
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');

// See sentry_hears_of_every_error.md. Authwall runs as a process
// of its own, with Sentry at a server that keeps every event it is sent.
describe('Sentry hears of every error | stories', function () {

    let dir;

    beforeEach(async function () {
        dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-sentry-hears-'));
    });

    afterEach(async function () {
        await fs.rm(dir, {recursive: true, force: true});
    });

    it('tells Ben of Ann\'s wrong password', async function () {
        this.timeout(20000);
        const sentry = await start_sentry();
        const authwall = await start_authwall(sentry.server, dir);
        try {
            const first = await fetch(`${authwall.url}/auth/status`);
            const cookie = first.headers.getSetCookie().map(v => v.split(';')[0]).join('; ');
            const {csrf_token} = await first.json();
            const answer = await fetch(`${authwall.url}/auth/sign-in`, {
                method: 'POST',
                headers: {cookie, 'content-type': 'application/json'},
                body: JSON.stringify({_csrf: csrf_token, username: 'ann', password: 'wrong'}),
                redirect: 'manual',
            });
            assert.strictEqual(answer.status, 302);
            const status = await (await fetch(`${authwall.url}/auth/status`, {headers: {cookie}})).json();
            assert.strictEqual(status.error, 'Invalid username or password');
        }
        finally {
            // The stop sends what is queued
            await authwall.stop();
            sentry.server.close();
        }
        assert.deepStrictEqual(sentry.events, ['Invalid username or password']);
    });

    it('tells Ben of the token Ann\'s script sends where tokens are off', async function () {
        this.timeout(20000);
        const sentry = await start_sentry();
        const authwall = await start_authwall(sentry.server, dir);
        try {
            const refused = await fetch(`${authwall.url}/`, {headers: {authorization: `Bearer awp_${'x'.repeat(43)}`}});
            assert.strictEqual(refused.status, 401);
            assert.strictEqual(await refused.text(), 'Personal access tokens are disabled');
        }
        finally {
            await authwall.stop();
            sentry.server.close();
        }
        assert.deepStrictEqual(sentry.events, ['Personal access tokens are disabled']);
    });

});

// A Sentry that keeps the message of every event it is sent
async function start_sentry()
{
    const events = [];
    const server = http.createServer(function (req, res) {
        let body = '';
        req.on('data', v => body += v).on('end', function () {
            events.push(...body.split('\n').map(event_exception).filter(Boolean));
            res.end('{}');
        });
    });
    await promisify(v => server.listen(0, '127.0.0.1', v));
    return {server, events};
}

// Authwall with Sentry at `sentry`
async function start_authwall(sentry, dir)
{
    const port = await find_free_port();
    const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`, AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:9',
        AUTHWALL_SENTRY_DSN: `http://key@127.0.0.1:${sentry.address().port}/1`};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: 'ignore'});
    const exited = new Promise(v => child.once('exit', v));
    const url = `http://127.0.0.1:${port}`;
    await health_wait(`${url}/auth/health`);
    return {url, stop: () => (child.kill('SIGTERM'), exited)};
}

// The exception's message of an envelope's line, or null for any other line
function event_exception(line)
{
    try {
        return JSON.parse(line).exception?.values?.[0]?.value ?? null;
    }
    catch (error) {
        return null;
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

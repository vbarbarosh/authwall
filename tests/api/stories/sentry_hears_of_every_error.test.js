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

    it('tells Ben of his app behind not answering, and why', async function () {
        this.timeout(20000);
        const sentry = await start_sentry();
        const authwall = await start_authwall(sentry.server, dir);
        try {
            const down = await fetch(`${authwall.url}/open/page`);
            assert.strictEqual(down.status, 502);
            assert.strictEqual(down.headers.get('content-type'), 'text/plain; charset=utf-8');
            assert.strictEqual(await down.text(), 'Upstream service unavailable');
        }
        finally {
            await authwall.stop();
            sentry.server.close();
        }
        assert.deepStrictEqual(sentry.events, ['Upstream service unavailable']);
        assert.match(sentry.causes[0], /ECONNREFUSED/);
    });

    it('tells Ben of the WebSocket Ann\'s page opens signed out', async function () {
        this.timeout(20000);
        const sentry = await start_sentry();
        const authwall = await start_authwall(sentry.server, dir);
        try {
            const {port} = new URL(authwall.url);
            const socket = net.connect(Number(port), '127.0.0.1');
            socket.on('error', () => null);
            socket.write(['GET /realtime HTTP/1.1', `Host: 127.0.0.1:${port}`, 'Connection: Upgrade', 'Upgrade: websocket', 'Sec-WebSocket-Version: 13', 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==', '', ''].join('\r\n'));
            let answer = '';
            socket.on('data', v => answer += v);
            await new Promise(v => socket.on('close', v));
            assert.strictEqual(answer, 'HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
        }
        finally {
            await authwall.stop();
            sentry.server.close();
        }
        assert.deepStrictEqual(sentry.events, ['Unauthorized']);
    });

    it('tells Ben of Ann\'s welcome mail that did not leave', async function () {
        this.timeout(20000);
        const sentry = await start_sentry();
        const authwall = await start_authwall(sentry.server, dir, {mail_fails: true});
        try {
            const first = await fetch(`${authwall.url}/auth/status`);
            const cookie = first.headers.getSetCookie().map(v => v.split(';')[0]).join('; ');
            const {csrf_token} = await first.json();
            const answer = await fetch(`${authwall.url}/auth/sign-up`, {
                method: 'POST',
                headers: {cookie, 'content-type': 'application/json'},
                body: JSON.stringify({_csrf: csrf_token, email: 'ann@authwall.test', password: 'pass1234', password_confirm: 'pass1234'}),
                redirect: 'manual',
            });
            assert.strictEqual(answer.status, 302);
            assert.strictEqual(answer.headers.get('location'), '/auth/email-verify/sent');
            // The mail leaves after the answer; a stop before it ends would
            // close the database under it
            await events_wait(sentry, 1);
        }
        finally {
            await authwall.stop();
            sentry.server.close();
        }
        assert.deepStrictEqual(sentry.events, ['Email delivery failed: mail unavailable\n\n{"message":"mail unavailable"}']);
    });

});

// A Sentry that keeps the message of every event it is sent, and of the
// cause it links
async function start_sentry()
{
    const events = [];
    const causes = [];
    const server = http.createServer(function (req, res) {
        let body = '';
        req.on('data', v => body += v).on('end', function () {
            for (const values of body.split('\n').map(event_exceptions).filter(Boolean)) {
                events.push(values.at(-1));
                causes.push(...values.slice(0, -1));
            }
            res.end('{}');
        });
    });
    await promisify(v => server.listen(0, '127.0.0.1', v));
    return {server, events, causes};
}

// Until `sentry` holds `count` events, or 5s pass
async function events_wait(sentry, count)
{
    for (let i = 0; i < 50 && sentry.events.length < count; ++i) {
        await new Promise(v => setTimeout(v, 100));
    }
}

// Authwall with Sentry at `sentry`, `/open/*` public, WebSockets on, the
// app behind at a port nothing listens on. With `mail_fails`, its mails go
// to Resend, which answers every one 500.
async function start_authwall(sentry, dir, {mail_fails = false} = {})
{
    const port = await find_free_port();
    const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`, AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:9', AUTHWALL_PUBLIC_PATHS: '/open/*', AUTHWALL_WEBSOCKETS: 'true',
        AUTHWALL_SENTRY_DSN: `http://key@127.0.0.1:${sentry.address().port}/1`};
    const node_args = [];
    if (mail_fails) {
        const preload = path.join(dir, 'resend_answers_500.js');
        await fs.writeFile(preload, `require(${JSON.stringify(require.resolve('nock'))}).default('https://api.resend.com').persist().post('/emails').reply(500, {message: 'mail unavailable'});\n`);
        node_args.push('--require', preload);
        Object.assign(env, {AUTHWALL_MAILER: 'resend', AUTHWALL_RESEND_KEY: 're_test', AUTHWALL_RESEND_FROM: 'Authwall <noreply@authwall.test>'});
    }
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, [...node_args, 'src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: 'ignore'});
    const exited = new Promise(v => child.once('exit', v));
    const url = `http://127.0.0.1:${port}`;
    await health_wait(`${url}/auth/health`);
    return {url, stop: () => (child.kill('SIGTERM'), exited)};
}

// The messages of an envelope line's exceptions, the causes first and the
// error last, as Sentry orders them; null for any other line
function event_exceptions(line)
{
    try {
        return JSON.parse(line).exception?.values?.map(v => v.value) ?? null;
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

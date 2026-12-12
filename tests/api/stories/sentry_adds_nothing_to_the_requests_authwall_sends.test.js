const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');
// The headers a tracing library adds to a request to tie it to its trace
const TRACE_HEADERS = ['baggage', 'sentry-trace', 'traceparent', 'tracestate'];

// See sentry_adds_nothing_to_the_requests_authwall_sends.md. Authwall runs
// as a process of its own, with Sentry on, in front of an app that keeps
// the headers of every request it is passed.
describe('Sentry adds nothing to the requests Authwall sends | stories', function () {

    let dir;
    let sentry;
    let app;

    beforeEach(async function () {
        dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-sentry-adds-'));
        sentry = await start_sentry();
        app = await start_app_behind();
    });

    afterEach(async function () {
        sentry.close();
        app.server.close();
        await fs.rm(dir, {recursive: true, force: true});
    });

    for (const traces_sample_rate of [null, '1']) {
        const tracing = traces_sample_rate ? 'tracing on' : 'tracing off';

        it(`passes Ann's page to the app behind with no header of its own Sentry, ${tracing}`, async function () {
            this.timeout(20000);
            const authwall = await start_authwall({sentry, app, dir, traces_sample_rate});
            try {
                const page = await fetch(`${authwall.url}/open/page`);
                assert.strictEqual(page.status, 200);
            }
            finally {
                await authwall.stop();
            }
            assert.strictEqual(app.requests.length, 1);
            assert.deepStrictEqual(trace_headers(app.requests[0]), {});
        });

        it(`passes the headers of the app's own Sentry as Ann's browser sent them, ${tracing}`, async function () {
            this.timeout(20000);
            const sent = {'sentry-trace': '771a43a4192642f0b136d5159a501700-b7ad6b7169203331-1', baggage: 'sentry-trace_id=771a43a4192642f0b136d5159a501700,sentry-public_key=shop'};
            const authwall = await start_authwall({sentry, app, dir, traces_sample_rate});
            try {
                const page = await fetch(`${authwall.url}/open/page`, {headers: sent});
                assert.strictEqual(page.status, 200);
            }
            finally {
                await authwall.stop();
            }
            assert.deepStrictEqual(trace_headers(app.requests[0]), sent);
        });

        it(`opens the page's WebSocket to the app behind with no header of its own Sentry, ${tracing}`, async function () {
            this.timeout(20000);
            const authwall = await start_authwall({sentry, app, dir, traces_sample_rate});
            const {port} = new URL(authwall.url);
            const socket = net.connect(Number(port), '127.0.0.1');
            try {
                const cookie = await sign_up(authwall, {username: 'ann'});
                socket.on('error', () => null);
                socket.write(['GET /realtime HTTP/1.1', `Host: 127.0.0.1:${port}`, `Origin: ${authwall.url}`, `Cookie: ${cookie}`, 'Connection: Upgrade', 'Upgrade: websocket', 'Sec-WebSocket-Version: 13', 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==', '', ''].join('\r\n'));
                await upgrades_wait(app, 1);
            }
            finally {
                socket.destroy();
                await authwall.stop();
            }
            assert.strictEqual(app.upgrades.length, 1);
            assert.deepStrictEqual(trace_headers(app.upgrades[0]), {});
        });

        it(`sends Ann's welcome mail to the mail service with no header of its own Sentry, ${tracing}`, async function () {
            this.timeout(20000);
            const authwall = await start_authwall({sentry, app, dir, traces_sample_rate});
            try {
                await sign_up(authwall, {email: 'ann@authwall.test'});
                // The mail leaves after the answer
                await mails_wait(authwall, 1);
            }
            finally {
                await authwall.stop();
            }
            const mails = await authwall.mails();
            assert.strictEqual(mails.length, 1);
            assert.deepStrictEqual(trace_headers(mails[0]), {});
        });

        it(`asks Google who Ann is with no header of its own Sentry, ${tracing}`, async function () {
            this.timeout(20000);
            const authwall = await start_authwall({sentry, app, dir, traces_sample_rate});
            try {
                const start = await fetch(`${authwall.url}/auth/google`, {redirect: 'manual'});
                const cookie = start.headers.getSetCookie().map(v => v.split(';')[0]).join('; ');
                const state = new URL(start.headers.get('location')).searchParams.get('state');
                const back = await fetch(`${authwall.url}/auth/google/callback?${new URLSearchParams({state, code: 'code'})}`, {headers: {cookie}, redirect: 'manual'});
                assert.strictEqual(back.headers.get('location'), '/');
            }
            finally {
                await authwall.stop();
            }
            // Her token, then who it stands for
            const asked = await authwall.google_requests();
            assert.strictEqual(asked.length, 2);
            assert.deepStrictEqual(asked.map(trace_headers), [{}, {}]);
        });
    }

});

// Signs a person up by `name`, a username or an address; the cookie of
// the session it leaves signed in
async function sign_up(authwall, name)
{
    const first = await fetch(`${authwall.url}/auth/status`);
    const cookie = first.headers.getSetCookie().map(v => v.split(';')[0]).join('; ');
    const {csrf_token} = await first.json();
    const answer = await fetch(`${authwall.url}/auth/sign-up`, {
        method: 'POST',
        headers: {cookie, 'content-type': 'application/json'},
        body: JSON.stringify({_csrf: csrf_token, ...name, password: 'pass1234', password_confirm: 'pass1234'}),
        redirect: 'manual',
    });
    assert.strictEqual(answer.headers.get('location'), '/');
    return answer.headers.getSetCookie().map(v => v.split(';')[0]).join('; ');
}

// The trace headers among `headers`, by name
function trace_headers(headers)
{
    return Object.fromEntries(Object.entries(headers).filter(v => TRACE_HEADERS.includes(v[0].toLowerCase())));
}

// A Sentry that takes every event and keeps none
async function start_sentry()
{
    const server = http.createServer(function (req, res) {
        req.resume().on('end', () => res.end('{}'));
    });
    await promisify(v => server.listen(0, '127.0.0.1', v));
    return server;
}

// The app behind: it keeps the headers of every request and of every
// WebSocket handshake it is passed
async function start_app_behind()
{
    const requests = [];
    const upgrades = [];
    const server = http.createServer(function (req, res) {
        requests.push(req.headers);
        res.end('the page');
    });
    server.on('upgrade', function (req, socket) {
        upgrades.push(req.headers);
        socket.destroy();
    });
    await promisify(v => server.listen(0, '127.0.0.1', v));
    return {server, requests, upgrades};
}

// Until the app behind has been passed `count` WebSocket handshakes, or 5s pass
async function upgrades_wait(app, count)
{
    for (let i = 0; (i < 50) && (app.upgrades.length < count); ++i) {
        await new Promise(v => setTimeout(v, 100));
    }
}

// Until `count` mails have reached the mail service, or 5s pass
async function mails_wait(authwall, count)
{
    for (let i = 0; (i < 50) && ((await authwall.mails()).length < count); ++i) {
        await new Promise(v => setTimeout(v, 100));
    }
}

// Authwall with Sentry at `sentry` and the app behind at `app`, `/open/*`
// public, WebSockets on and open to an account with no confirmed address.
// Its mails go to Resend and its sign-in with Google to Google: each keeps
// the headers of every request it is sent in a file of `dir`.
async function start_authwall({sentry, app, dir, traces_sample_rate})
{
    const port = await find_free_port();
    const mails_file = path.join(dir, 'mails.jsonl');
    const google_file = path.join(dir, 'google.jsonl');
    const preload = path.join(dir, 'services_keep_headers.js');
    await fs.writeFile(preload, `
        const fs = require('fs');
        const nock = require(${JSON.stringify(require.resolve('nock'))}).default;
        function keep(file, body)
        {
            return function (request) {
                fs.appendFileSync(file, JSON.stringify(Object.fromEntries(request.headers)).concat('\\n'));
                return [200, body];
            };
        }
        nock('https://api.resend.com').persist().post('/emails').reply(keep(${JSON.stringify(mails_file)}, {id: 'mail'}));
        nock('https://oauth2.googleapis.com').persist().post('/token').reply(keep(${JSON.stringify(google_file)}, {access_token: 'token'}));
        nock('https://www.googleapis.com').persist().get('/oauth2/v3/userinfo').reply(keep(${JSON.stringify(google_file)}, {sub: 'google-ann', name: 'Ann', picture: null, email: 'ann@authwall.test', email_verified: true}));
    `);
    const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`, AUTHWALL_UPSTREAM_URL: `http://127.0.0.1:${app.server.address().port}`, AUTHWALL_PUBLIC_PATHS: '/open/*', AUTHWALL_WEBSOCKETS: 'true', AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'false',
        AUTHWALL_SENTRY_DSN: `http://key@127.0.0.1:${sentry.address().port}/1`, AUTHWALL_MAILER: 'resend', AUTHWALL_RESEND_KEY: 're_test', AUTHWALL_RESEND_FROM: 'Authwall <noreply@authwall.test>',
        AUTHWALL_GOOGLE_CLIENT_ID: 'id', AUTHWALL_GOOGLE_CLIENT_SECRET: 'secret', AUTHWALL_GOOGLE_REDIRECT_URL: `http://127.0.0.1:${port}/auth/google/callback`, AUTHWALL_FLOWS: 'username,email,google'};
    if (traces_sample_rate) {
        env.AUTHWALL_SENTRY_TRACES_SAMPLE_RATE = traces_sample_rate;
    }
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['--require', preload, 'src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: 'ignore'});
    const exited = new Promise(v => child.once('exit', v));
    const url = `http://127.0.0.1:${port}`;
    await health_wait(`${url}/auth/health`);
    return {
        url,
        stop: () => (child.kill('SIGTERM'), exited),
        // The headers of every mail the mail service was sent
        mails: () => read_kept_headers(mails_file),
        // The headers of every request Google was sent
        google_requests: () => read_kept_headers(google_file),
    };
}

// The headers a stand-in kept in `file`, a request a line; none before
// the first request
async function read_kept_headers(file)
{
    const text = await fs.readFile(file, 'utf8').catch(() => '');
    return text.split('\n').filter(Boolean).map(v => JSON.parse(v));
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

const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const hold_port = require('../../hold_port');
const http = require('http');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');
const wait_for_authwall_ready = require('../../wait_for_authwall_ready');

const GITHUB_SECRET = 'authwalls-own-github-secret';
const GOOGLE_SECRET = 'authwalls-own-google-secret';
const MAIL_KEY = 're_authwalls_own_key';
const ROOT = path.resolve(__dirname, '../../..');
const TOLD_DELETED = 'Nobody signs in with Google: it refuses AUTHWALL_GOOGLE_CLIENT_ID and AUTHWALL_GOOGLE_CLIENT_SECRET: invalid_client: The OAuth client was not found.';
const TOLD_MAIL = 'No mail leaves: Resend refuses the key in AUTHWALL_RESEND_KEY: API key is invalid';
const TOLD_WRONG = 'Nobody signs in with Google: it refuses AUTHWALL_GOOGLE_CLIENT_ID and AUTHWALL_GOOGLE_CLIENT_SECRET: invalid_client: Unauthorized';

// What each service answers the question about its key
const GITHUB_TAKES = {url: 'https://github.com/login/oauth/access_token', method: 'POST', status: 200, body: {error: 'bad_verification_code', error_description: 'The code passed is incorrect or expired.'}};
const GOOGLE_DELETED = {url: 'https://oauth2.googleapis.com/token', method: 'POST', status: 401, body: {error: 'invalid_client', error_description: 'The OAuth client was not found.'}};
const GOOGLE_REFUSES = {...GOOGLE_DELETED, body: {error: 'invalid_client', error_description: 'Unauthorized'}};
const GOOGLE_TAKES = {...GOOGLE_DELETED, status: 400, body: {error: 'invalid_grant', error_description: 'Malformed auth code.'}};
const RESEND_REFUSES = {url: 'https://api.resend.com/domains', method: 'GET', status: 400, body: {name: 'validation_error', message: 'API key is invalid'}};
const RESEND_TAKES = {...RESEND_REFUSES, status: 200, body: {data: []}};

// See google_secret_that_never_worked_stops_the_start.md. Authwall runs as
// a process of its own, with Sentry at a server that keeps all it is sent.
describe('Google secret that never worked stops the start | stories', function () {

    this.timeout(30000);

    let dir;
    let sentry;

    beforeEach(async function () {
        dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-google-secret-'));
        sentry = await start_sentry();
    });

    afterEach(async function () {
        sentry.server.close();
        await fs.rm(dir, {recursive: true, force: true});
    });

    it('stops the start naming each key refused, and starts once Olga copies them right', async function () {
        const stopped = await start_authwall({dir, sentry, answers: [GOOGLE_REFUSES, GITHUB_TAKES, RESEND_REFUSES]});
        assert.strictEqual(stopped.is_ready, false);
        assert.strictEqual(await stopped.exited, 1);
        assert.ok(stopped.output().includes(`${TOLD_WRONG}\n${TOLD_MAIL}\n`), stopped.output());
        for (const secret of [GOOGLE_SECRET, GITHUB_SECRET, MAIL_KEY]) {
            assert.ok(!stopped.output().includes(secret), `${secret} is in the output`);
        }

        const authwall = await start_authwall({dir, sentry, answers: [GOOGLE_TAKES, GITHUB_TAKES, RESEND_TAKES]});
        await authwall.stop();
        assert.ok(authwall.is_ready, authwall.output());
    });

    it('stops the start on a new secret copied in part, though the one before it worked', async function () {
        const before = await start_authwall({dir, sentry, answers: [GOOGLE_TAKES, GITHUB_TAKES, RESEND_TAKES]});
        await before.stop();
        assert.ok(before.is_ready, before.output());

        const stopped = await start_authwall({dir, sentry, answers: [GOOGLE_REFUSES, GITHUB_TAKES, RESEND_TAKES], google_secret: 'authwalls-new-go'});
        assert.strictEqual(stopped.is_ready, false);
        assert.strictEqual(await stopped.exited, 1);
        assert.ok(stopped.output().includes(TOLD_WRONG), stopped.output());
    });

    it('starts with an app deleted since it worked, tells Olga in the log and in Sentry, and signs Ann in', async function () {
        const before = await start_authwall({dir, sentry, answers: [GOOGLE_TAKES, GITHUB_TAKES, RESEND_TAKES]});
        await before.stop();
        assert.ok(before.output().includes('[oauth_secret_accepted] provider=oauth_google'), before.output());

        const authwall = await start_authwall({dir, sentry, answers: [GOOGLE_DELETED, GITHUB_TAKES, RESEND_TAKES]});
        try {
            assert.ok(authwall.is_ready, authwall.output());
            await wait_until(() => sentry.received.join('').includes(TOLD_DELETED) && authwall.output().includes('provider=oauth_github'));
            assert.strictEqual(await is_signed_in_after(authwall.url, 'ann', 'anns-pass-123'), true);
        }
        finally {
            await authwall.stop();
        }
        assert.strictEqual(sentry.received.join('').split(`"value":"${TOLD_DELETED}"`).length - 1, 1);
        assert.ok(authwall.output().includes(TOLD_DELETED), authwall.output());
        assert.ok(authwall.output().includes('[oauth_secret_accepted] provider=oauth_github'), authwall.output());
        assert.ok(!authwall.output().includes('microsoft was asked'), authwall.output());
        for (const secret of [GOOGLE_SECRET, GITHUB_SECRET, MAIL_KEY]) {
            assert.ok(!authwall.output().includes(secret), `${secret} is in the log`);
            assert.ok(!sentry.received.join('').includes(secret), `${secret} went to Sentry`);
        }
    });

});

// A Sentry that keeps the text of all it is sent.
async function start_sentry()
{
    const received = [];
    const server = http.createServer(function (req, res) {
        let body = '';
        req.on('data', v => body += v).on('end', function () {
            received.push(body);
            res.end('{}');
        });
    });
    await promisify(v => server.listen(0, '127.0.0.1', v));
    return {server, received};
}

// Until `is_done` says so, or 10s pass.
async function wait_until(is_done)
{
    for (let i = 0; (i < 100) && !is_done(); ++i) {
        await new Promise(v => setTimeout(v, 100));
    }
}

// A sign-in at `url`: whether /auth/status then says it is signed in.
async function is_signed_in_after(url, username, password)
{
    const first = await fetch(`${url}/auth/status`);
    const {csrf_token} = await first.json();
    const answer = await fetch(`${url}/auth/sign-in`, {
        method: 'POST',
        headers: {cookie: cookies_of(first), 'content-type': 'application/json'},
        body: JSON.stringify({_csrf: csrf_token, username, password}),
        redirect: 'manual',
    });
    const status = await fetch(`${url}/auth/status`, {headers: {cookie: cookies_of(answer)}});
    return (await status.json()).authenticated;
}

function cookies_of(response)
{
    return response.headers.getSetCookie().map(v => v.split(';')[0]).join('; ');
}

// Authwall with Ann's account, passwords, three providers and Resend. The
// services answer the question about their keys with `answers`. It listens
// when `is_ready`.
async function start_authwall({dir, sentry, answers, google_secret = GOOGLE_SECRET})
{
    const port = await hold_port();
    const url = `http://127.0.0.1:${port}`;
    const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port),
        AUTHWALL_PUBLIC_URL: url, AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:9', AUTHWALL_SEED: 'ann:anns-pass-123', AUTHWALL_FLOWS: 'username,google,github,microsoft',
        AUTHWALL_SENTRY_DSN: `http://key@127.0.0.1:${sentry.server.address().port}/1`, AUTHWALL_MAILER: 'resend', AUTHWALL_RESEND_KEY: MAIL_KEY, AUTHWALL_RESEND_FROM: 'Authwall <noreply@authwall.test>'};
    for (const [name, secret] of [['google', google_secret], ['github', GITHUB_SECRET], ['microsoft', 'authwalls-own-microsoft-secret']]) {
        env[`AUTHWALL_${name.toUpperCase()}_CLIENT_ID`] = 'authwalls-app';
        env[`AUTHWALL_${name.toUpperCase()}_CLIENT_SECRET`] = secret;
        env[`AUTHWALL_${name.toUpperCase()}_REDIRECT_URL`] = `${url}/auth/${name}/callback`;
    }
    const preload = path.join(dir, 'services_answer.js');
    await fs.writeFile(preload, `
        const nock = require(${JSON.stringify(require.resolve('nock'))}).default;
        for (const {url, method, status, body} of ${JSON.stringify(answers)}) {
            const {origin, pathname} = new URL(url);
            nock(origin).intercept(pathname, method).reply(status, body);
        }
        nock('https://login.microsoftonline.com').post(() => true).reply(function () {
            console.log('microsoft was asked');
            return [400, {error: 'invalid_grant'}];
        });
    `);
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['--require', preload, 'src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: ['ignore', 'pipe', 'pipe']});
    const exited = new Promise(v => child.once('exit', v));
    const chunks = [];
    child.stdout.on('data', v => chunks.push(v));
    child.stderr.on('data', v => chunks.push(v));
    return {
        is_ready: await wait_for_authwall_ready(child),
        url,
        output: () => Buffer.concat(chunks).toString(),
        // Its exit code, once it has exited
        exited,
        stop: () => (child.kill('SIGTERM'), exited),
    };
}

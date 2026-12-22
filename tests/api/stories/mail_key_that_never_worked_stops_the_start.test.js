const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const hold_port = require('../../hold_port');
const http = require('http');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');
const wait_for_authwall_ready = require('../../wait_for_authwall_ready');

const KEY = 're_authwall_own_key';
const ROOT = path.resolve(__dirname, '../../..');
const TOLD = 'No mail leaves: Resend refuses the key in AUTHWALL_RESEND_KEY: API key is invalid';

// What Resend answers the question about a key
const TAKES = {status: 200, body: {data: []}};
const REFUSES = {status: 400, body: {name: 'validation_error', message: 'API key is invalid'}};
const SENDS_ALONE = {status: 401, body: {name: 'restricted_api_key', message: 'This API key is restricted to only send emails.'}};
const TOO_LATE = {...TAKES, after_ms: 6000};

// See mail_key_that_never_worked_stops_the_start.md. Authwall runs as a
// process of its own, with Sentry at a server that keeps all it is
// sent.
describe('Mail key that never worked stops the start | stories', function () {

    this.timeout(30000);

    let dir;
    let sentry;

    beforeEach(async function () {
        dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-mail-key-'));
        sentry = await start_sentry();
    });

    afterEach(async function () {
        sentry.server.close();
        await fs.rm(dir, {recursive: true, force: true});
    });

    it('stops the start on a key copied in part, naming its variable, and starts once Olga copies it whole', async function () {
        const stopped = await start_authwall({dir, sentry, key: KEY.slice(0, -4), key_answer: REFUSES});
        assert.strictEqual(stopped.is_ready, false);
        assert.strictEqual(await stopped.exited, 1);
        assert.ok(stopped.output().includes(TOLD), stopped.output());
        assert.ok(!stopped.output().includes(KEY.slice(0, -4)), 'the key is in the output');

        const authwall = await start_authwall({dir, sentry, key: KEY, key_answer: TAKES});
        await authwall.stop();
        assert.ok(authwall.is_ready, authwall.output());
    });

    it('starts with a key deleted since it worked, tells Olga in the log and in Sentry, and signs Ann in', async function () {
        const before = await start_authwall({dir, sentry, key: KEY, key_answer: TAKES});
        await before.stop();
        assert.ok(before.output().includes('[mail_key_accepted]'), before.output());
        assert.ok(!await is_in_database(dir, KEY), 'the key is in the database');

        const authwall = await start_authwall({dir, sentry, key: KEY, key_answer: REFUSES});
        try {
            assert.ok(authwall.is_ready, authwall.output());
            await wait_until(() => sentry.received.join('').includes(TOLD));
            assert.strictEqual(await is_signed_in_after(authwall.url, 'ann', 'anns-pass-123'), true);
        }
        finally {
            await authwall.stop();
        }
        assert.strictEqual(sentry.received.join('').split(`"value":"${TOLD}"`).length - 1, 1);
        assert.ok(authwall.output().includes(TOLD), authwall.output());
        assert.ok(!authwall.output().includes(KEY), 'the key is in the log');
        assert.ok(!sentry.received.join('').includes(KEY), 'the key went to Sentry');
    });

    it('starts with a key made to send mails alone', async function () {
        const authwall = await start_authwall({dir, sentry, key: KEY, key_answer: SENDS_ALONE});
        await authwall.stop();
        assert.ok(authwall.is_ready, authwall.output());
        assert.ok(authwall.output().includes('[mail_key_accepted]'), authwall.output());
    });

    it('starts while the mail service does not answer, tells Sentry nothing, and asks again at the next start', async function () {
        const authwall = await start_authwall({dir, sentry, key: KEY, key_answer: TOO_LATE});
        assert.ok(authwall.is_ready, authwall.output());
        assert.strictEqual(await authwall.stop(), 0);
        assert.ok(authwall.output().includes('[mail_key_unanswered] ⚠️ error="no answer in 5000ms"'), authwall.output());
        assert.ok(!sentry.received.join('').includes('"type":"event"'), sentry.received.join(''));

        const next = await start_authwall({dir, sentry, key: KEY, key_answer: REFUSES});
        assert.strictEqual(next.is_ready, false);
        assert.ok(next.output().includes(TOLD), next.output());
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

// Whether `text` stands anywhere in the database's files
async function is_in_database(dir, text)
{
    const names = (await fs.readdir(dir)).filter(v => v.startsWith('db.sqlite3'));
    const files = await Promise.all(names.map(v => fs.readFile(path.join(dir, v))));
    return files.some(v => v.includes(text));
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

// Authwall with Ann's account, its mails at Resend, which answers the
// question about the key with `key_answer`. It listens when `is_ready`.
async function start_authwall({dir, sentry, key, key_answer: {status, body, after_ms = 0}})
{
    const port = await hold_port();
    const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`, AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:9', AUTHWALL_SEED: 'ann:anns-pass-123',
        AUTHWALL_SENTRY_DSN: `http://key@127.0.0.1:${sentry.server.address().port}/1`, AUTHWALL_MAILER: 'resend', AUTHWALL_RESEND_KEY: key, AUTHWALL_RESEND_FROM: 'Authwall <noreply@authwall.test>'};
    const preload = path.join(dir, 'resend_answers.js');
    await fs.writeFile(preload, `require(${JSON.stringify(require.resolve('nock'))}).default('https://api.resend.com').get('/domains').delay(${after_ms}).reply(${status}, ${JSON.stringify(body)});\n`);
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['--require', preload, 'src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: ['ignore', 'pipe', 'pipe']});
    const exited = new Promise(v => child.once('exit', v));
    const chunks = [];
    child.stdout.on('data', v => chunks.push(v));
    child.stderr.on('data', v => chunks.push(v));
    return {
        is_ready: await wait_for_authwall_ready(child),
        url: `http://127.0.0.1:${port}`,
        output: () => Buffer.concat(chunks).toString(),
        // Its exit code, once it has exited
        exited,
        stop: () => (child.kill('SIGTERM'), exited),
    };
}

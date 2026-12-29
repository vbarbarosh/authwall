const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const hold_port = require('../../hold_port');
const http = require('http');
const make_certificate = require('../../make_certificate');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');
const start_smtp_server = require('../../start_smtp_server');
const wait_for_authwall_ready = require('../../wait_for_authwall_ready');

const MAILBOX = {user: 'notes@myapp.test', password: 'pass#word'};
const ROOT = path.resolve(__dirname, '../../..');

// See mail_server_of_her_own_brings_the_reset_letter.md. Authwall runs as a
// process of its own beside a mail server of the test, with Sentry at a
// server that keeps all it is sent.
describe('Mail server of her own brings the reset letter | stories', function () {

    this.timeout(30000);

    let dir;
    let sentry;

    const certificate = make_certificate();

    beforeEach(async function () {
        dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-mail-server-'));
        sentry = await start_sentry();
        await fs.writeFile(path.join(dir, 'company-ca.pem'), certificate.cert);
    });

    afterEach(async function () {
        sentry.server.close();
        await fs.rm(dir, {recursive: true, force: true});
    });

    it('brings Bob the reset letter, whose link sets a new password', async function () {
        await using mail = await start_smtp_server({...MAILBOX, certificate, tls_mode: 'starttls'});
        const authwall = await start_authwall({dir, sentry, mail_port: mail.port});
        try {
            assert.ok(authwall.is_ready, authwall.output());
            assert.ok(authwall.output().includes('[mail_key_accepted]'), authwall.output());
            assert.deepStrictEqual(mail.letters, []);

            await post(authwall.url, '/auth/password-reset/request', {email: 'bob@myapp.test'});
            await wait_until(() => mail.letters.length > 0);
            const [letter] = mail.letters;
            assert.strictEqual(letter.from, 'noreply@myapp.test');
            assert.deepStrictEqual(letter.to, ['bob@myapp.test']);
            assert.strictEqual(letter.headers.from, 'Notes <noreply@myapp.test>');
            assert.strictEqual(letter.headers.subject, 'Reset your password');

            const token = letter.text.match(/token=(\w+)/)[1];
            await post(authwall.url, '/auth/password-reset/confirm', {token, password: 'bobs-new-pass-456', password_confirm: 'bobs-new-pass-456'});
            assert.strictEqual(await is_signed_in_after(authwall.url, 'bob', 'bobs-new-pass-456'), true);
        }
        finally {
            await authwall.stop();
        }
        assert.ok(!await is_in_database(dir, MAILBOX.password), 'the password is in the database');
        assert.ok(!await is_in_database(dir, encodeURIComponent(MAILBOX.password)), 'the address is in the database');
        assert_no_mailbox(authwall.output());
    });

    it('stops the start on a wrong password, and Olga reads why', async function () {
        await using mail = await start_smtp_server({...MAILBOX, password: 'another', certificate, tls_mode: 'starttls'});
        const authwall = await start_authwall({dir, sentry, mail_port: mail.port});

        assert.strictEqual(authwall.is_ready, false);
        assert.strictEqual(await authwall.exited, 1);
        assert.ok(authwall.output().includes('No mail leaves: the mail server refuses the user and the password in AUTHWALL_SMTP_URL: 535 5.7.8 Authentication credentials invalid'), authwall.output());
        assert_no_mailbox(authwall.output());
    });

    it('stops the start on a server with no STARTTLS, and tells it no password', async function () {
        await using mail = await start_smtp_server(MAILBOX);
        const authwall = await start_authwall({dir, sentry, mail_port: mail.port});

        assert.strictEqual(authwall.is_ready, false);
        assert.ok(authwall.output().includes('No mail leaves: the mail server in AUTHWALL_SMTP_URL offers no STARTTLS, and nothing is sent to it without: 502 5.5.1 Command not implemented'), authwall.output());
        assert.deepStrictEqual(mail.lines.map(v => v.split(' ')[0]), ['EHLO', 'STARTTLS']);
    });

    it('stops the start on the company\'s certificate until Node.js is told to trust it', async function () {
        await using mail = await start_smtp_server({...MAILBOX, certificate, tls_mode: 'starttls'});
        const authwall = await start_authwall({dir, sentry, mail_port: mail.port, env: {NODE_EXTRA_CA_CERTS: ''}});

        assert.strictEqual(authwall.is_ready, false);
        assert.ok(authwall.output().includes('No mail leaves: the mail server in AUTHWALL_SMTP_URL shows a certificate that does not hold: self-signed certificate'), authwall.output());
        assert.deepStrictEqual(mail.lines.map(v => v.split(' ')[0]), ['EHLO', 'STARTTLS']);
    });

    it('starts while the server is down, and mails once it is back', async function () {
        const mail_port = await hold_port();
        const authwall = await start_authwall({dir, sentry, mail_port});
        try {
            assert.ok(authwall.is_ready, authwall.output());
            assert.ok(authwall.output().includes(`[mail_key_unanswered] ⚠️ error="connect ECONNREFUSED 127.0.0.1:${mail_port}"`), authwall.output());

            await using mail = await start_smtp_server({...MAILBOX, port: mail_port, certificate, tls_mode: 'starttls'});
            await post(authwall.url, '/auth/password-reset/request', {email: 'bob@myapp.test'});
            await wait_until(() => mail.letters.length > 0);
            assert.deepStrictEqual(mail.letters.map(v => v.to), [['bob@myapp.test']]);
        }
        finally {
            await authwall.stop();
        }
        assert.ok(!sentry.received.join('').includes('"type":"event"'), sentry.received.join(''));
    });

    // The server lets Authwall in at the start and turns it away later, with
    // all it was sent in its words.
    it('tells Olga what the server said of a letter that did not leave, and nobody the mailbox', async function () {
        let is_locked = false;

        const said = `535 5.7.8 ${MAILBOX.user} with ${MAILBOX.password} is locked, sent ${base64(`\0${MAILBOX.user}\0${MAILBOX.password}`)}`;
        await using mail = await start_smtp_server({...MAILBOX, certificate, tls_mode: 'starttls', reply: v => (is_locked && (v.verb === 'AUTH')) ? said : undefined});
        const authwall = await start_authwall({dir, sentry, mail_port: mail.port});
        const told = 'Email delivery failed: Invalid login: 535 5.7.8 *** with *** is locked, sent ***';
        try {
            assert.ok(authwall.is_ready, authwall.output());
            is_locked = true;
            const {text} = await post(authwall.url, '/auth/password-reset/request', {email: 'bob@myapp.test'});
            assert_no_mailbox(text);
            await wait_until(() => sentry.received.join('').includes(told));
        }
        finally {
            await authwall.stop();
        }
        assert.ok(authwall.output().includes(told), authwall.output());
        assert.ok(sentry.received.join('').includes(told), sentry.received.join(''));
        assert_no_mailbox(authwall.output());
        assert_no_mailbox(sentry.received.join(''));
        for (const text of [MAILBOX.password, base64(MAILBOX.password), MAILBOX.user]) {
            assert.ok(!await is_in_database(dir, text), `${text} is in the database`);
        }
    });

});

function base64(text)
{
    return Buffer.from(text).toString('base64');
}

// The user and the password in no form: as they are, as the address has
// them, as the sign-in sends them.
function assert_no_mailbox(text)
{
    const {user, password} = MAILBOX;
    for (const secret of [user, password, encodeURIComponent(user), encodeURIComponent(password), base64(user), base64(password), base64(`\0${user}\0${password}`)]) {
        assert.ok(!text.includes(secret), `${secret} is in:\n${text}`);
    }
}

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

// A form of the page, posted by a browser that just opened it: the answer's
// text, and the cookies the browser holds after it.
async function post(url, pathname, body)
{
    const first = await fetch(`${url}/auth/status`);
    const {csrf_token} = await first.json();
    const response = await fetch(`${url}${pathname}`, {
        method: 'POST',
        headers: {cookie: cookies_of(first), 'content-type': 'application/json'},
        body: JSON.stringify({_csrf: csrf_token, ...body}),
        redirect: 'manual',
    });
    return {text: await response.text(), cookies: cookies_of(response)};
}

// A sign-in at `url`: whether /auth/status then says it is signed in.
async function is_signed_in_after(url, username, password)
{
    const {cookies} = await post(url, '/auth/sign-in', {username, password});
    const status = await fetch(`${url}/auth/status`, {headers: {cookie: cookies}});
    return (await status.json()).authenticated;
}

function cookies_of(response)
{
    return response.headers.getSetCookie().map(v => v.split(';')[0]).join('; ');
}

// Authwall with Bob's account, its letters through the mail server on
// `mail_port`, whose certificate it trusts. It listens when `is_ready`.
async function start_authwall({dir, sentry, mail_port, env = {}})
{
    const port = await hold_port();
    const {user, password} = MAILBOX;
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {
        cwd: ROOT,
        env: {
            ...clean_env,
            AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`,
            AUTHWALL_LOGGER: 'stdout',
            AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`,
            AUTHWALL_SECRET: 'a'.repeat(32),
            AUTHWALL_SEED: 'bob:bobs-pass-123:bob@myapp.test',
            AUTHWALL_SENTRY_DSN: `http://key@127.0.0.1:${sentry.server.address().port}/1`,
            AUTHWALL_SMTP_FROM: 'Notes <noreply@myapp.test>',
            AUTHWALL_SMTP_URL: `smtp://${encodeURIComponent(user)}:${encodeURIComponent(password)}@127.0.0.1:${mail_port}`,
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:9',
            LISTEN: '127.0.0.1',
            NODE_EXTRA_CA_CERTS: path.join(dir, 'company-ca.pem'),
            PORT: String(port),
            ...env,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
    });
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

const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const hold_port = require('../../hold_port');
const os = require('os');
const path = require('path');
const wait_for_authwall_ready = require('../../wait_for_authwall_ready');

const ROOT = path.resolve(__dirname, '../../..');
const TOO_MANY = 'Too many requests, please try again later';

// Every request that mails a letter to an address the asker names or signed
// up with, and whether it is made signed in.
const LETTERS = [
    {name: 'the verification email, sent again', url: '/auth/email-verify/request', fields: {}, is_signed_in: true},
    {name: 'an address added', url: '/auth/email/add', fields: {email: 'vera@corp.test'}, is_signed_in: true},
    {name: 'an email change', url: '/auth/email-change/request', fields: {email: 'vera@corp.test'}, is_signed_in: true},
    {name: 'a code to confirm it is you', url: '/auth/confirm/request', fields: {}, is_signed_in: true},
    {name: 'a sign-up', url: '/auth/sign-up', fields: {email: 'vera@corp.test', password: 'pass-1234', password_confirm: 'pass-1234'}},
    {name: 'a password reset', url: '/auth/password-reset/request', fields: {email: 'vera@corp.test'}},
    {name: 'a sign-in link', url: '/auth/magic-link/request', fields: {email: 'vera@corp.test'}},
];

// See verification_email_has_the_hourly_limit_of_every_letter.md.
describe('The verification email has the hourly limit of every letter | stories', function () {

    this.timeout(30000);

    let authwall;

    // Someone signs up with an address that is not theirs. Their session's
    // cookies stand in every browser below that is signed in.
    const cookies = new Map();

    before(async function () {
        authwall = await start_authwall();
        const browser = make_browser(authwall, cookies, '198.51.100.8');
        const signed_up = await browser.post('/auth/sign-up', {email: 'vera@corp.example', password: 'pass-1234', password_confirm: 'pass-1234'});
        assert.deepStrictEqual(signed_up, {next: '/'});
    });

    after(async function () {
        await authwall?.[Symbol.asyncDispose]();
    });

    for (const letter of LETTERS) {
        it(`${letter.name}: the sixth within an hour from one computer is refused`, async function () {
            const errors = [];
            for (let i = 0; i < 6; i++) {
                const browser = make_browser(authwall, letter.is_signed_in ? cookies : new Map());
                errors.push((await browser.post(letter.url, letter.fields)).error);
            }
            assert.deepStrictEqual(errors.map(v => v === TOO_MANY), [false, false, false, false, false, true], JSON.stringify(errors));
        });
    }

    it('another computer is not refused: the limit is each one\'s own', async function () {
        const browser = make_browser(authwall, cookies, '198.51.100.7');
        assert.notStrictEqual((await browser.post('/auth/email-verify/request', {})).error, TOO_MANY);
    });

});

// Authwall behind one proxy on this machine, its limits on.
async function start_authwall()
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-letters-'));
    const port = await hold_port();
    const env = {
        AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'false',
        AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`,
        AUTHWALL_FLOWS: 'username,email,magic_link',
        AUTHWALL_LOGGER: 'stdout',
        AUTHWALL_MAILER: 'fake',
        AUTHWALL_SECRET: 'a'.repeat(32),
        AUTHWALL_TRUST_PROXY: 'loopback',
        LISTEN: '127.0.0.1',
        PORT: String(port),
    };
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: ['ignore', 'pipe', 'ignore']});
    if (!await wait_for_authwall_ready(child)) {
        throw new Error(`Authwall exited with ${child.exitCode}`);
    }
    return {
        url: `http://127.0.0.1:${port}`,
        [Symbol.asyncDispose]: async function () {
            child.kill('SIGTERM');
            await new Promise(v => (child.exitCode === null) ? child.once('close', v) : v());
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
}

// A browser with these cookies at this address, as a proxy in front would
// write it. It posts as the page does, and is told the outcome.
function make_browser(authwall, cookies, address = '198.51.100.9')
{
    return {post};

    async function post(url, fields) {
        const {csrf_token} = await (await request('/auth/status')).json();
        const r = await request(url, {method: 'POST', body: new URLSearchParams({...fields, _csrf: csrf_token})});
        return r.json();
    }

    async function request(url, options = {}) {
        const r = await fetch(`${authwall.url}${url}`, {
            ...options,
            headers: {'Cookie': Array.from(cookies.values()).join('; '), 'X-Authwall-Landing': 'ask', 'X-Forwarded-For': address},
            redirect: 'manual',
        });
        for (const cookie of r.headers.getSetCookie()) {
            cookies.set(cookie.split('=')[0], cookie.split(';')[0]);
        }
        return r;
    }
}

const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');
const ASKED = 'Confirm it is you before creating a token';
const TOO_MANY = 'Too many requests, please try again later';

// See third_token_within_the_hour_is_created.md.
describe('A third token within the hour is created | stories', function () {

    this.timeout(30000);

    it('Ann creates five tokens in an hour, confirming it is her for each; the sixth is refused before she is asked', async function () {
        await using authwall = await start_authwall();
        const ann = browser_make(authwall, '198.51.100.9');
        await browser_post(ann, '/auth/sign-in', {username: 'ann', password: 'pass1234'});

        const answers = [];
        for (let i = 1; i <= 5; i++) {
            answers.push(await token_create_confirmed(ann, `laptop ${i}`));
        }
        assert.deepStrictEqual(answers, Array(5).fill([ASKED, 'created']));
        assert.strictEqual(await token_create(ann, 'laptop 6'), TOO_MANY);
    });

    it('a post only asked to confirm creates no token and counts none: after ten of them Ann still creates five', async function () {
        await using authwall = await start_authwall();
        const ann = browser_make(authwall, '198.51.100.9');
        await browser_post(ann, '/auth/sign-in', {username: 'ann', password: 'pass1234'});

        const asked = [];
        for (let i = 0; i < 10; i++) {
            asked.push(await token_create(ann, 'laptop'));
        }
        assert.deepStrictEqual(asked, Array(10).fill(ASKED));
        const answers = [];
        for (let i = 1; i <= 5; i++) {
            answers.push(await token_create_confirmed(ann, `laptop ${i}`));
        }
        assert.deepStrictEqual(answers, Array(5).fill([ASKED, 'created']));
    });

});

// The answer to a token asked for: 'created', or the words the page shows.
async function token_create(browser, label)
{
    const status = await browser_post(browser, '/auth/personal-access-tokens', {label});
    if (status === 200) {
        return 'created';
    }
    return (await browser_get_json(browser, '/auth/status')).error;
}

// A token asked for, confirmed with Ann's password, and asked for again, as
// the page does: the answer to each ask.
async function token_create_confirmed(browser, label)
{
    const asked = await token_create(browser, label);
    const {confirmation} = await browser_get_json(browser, '/auth/status');
    await browser_post(browser, '/auth/confirm', {password: 'pass1234', confirmation_uid: confirmation?.uid ?? null});
    return [asked, await token_create(browser, label)];
}

// A browser of its own at this address, as a proxy in front would write it.
function browser_make(authwall, address)
{
    return {url: authwall.url, address, cookies: new Map()};
}

function browser_headers(browser)
{
    const cookie = Array.from(browser.cookies).map(v => `${v[0]}=${v[1]}`).join('; ');
    return {'X-Forwarded-For': browser.address, Cookie: cookie};
}

function browser_keep_cookies(browser, response)
{
    for (const line of response.headers.getSetCookie()) {
        const [pair] = line.split(';');
        const at = pair.indexOf('=');
        browser.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
}

async function browser_get_json(browser, url)
{
    const response = await fetch(`${browser.url}${url}`, {headers: browser_headers(browser)});
    browser_keep_cookies(browser, response);
    return response.json();
}

// A form's post with the session's CSRF token; the answer's status.
async function browser_post(browser, url, body)
{
    const {csrf_token} = await browser_get_json(browser, '/auth/status');
    const response = await fetch(`${browser.url}${url}`, {
        method: 'POST',
        headers: {...browser_headers(browser), 'Content-Type': 'application/json'},
        body: JSON.stringify({...body, _csrf: csrf_token}),
        redirect: 'manual',
    });
    browser_keep_cookies(browser, response);
    await response.arrayBuffer();
    return response.status;
}

// Authwall behind one proxy on this machine, its limits on, with Ann, who
// may create tokens.
async function start_authwall()
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-tokens-'));
    const port = await find_free_port();
    const env = {
        AUTHWALL_BCRYPT_ROUNDS: '4',
        AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`,
        AUTHWALL_LOGGER: 'stdout',
        AUTHWALL_PERSONAL_ACCESS_TOKENS: 'true',
        AUTHWALL_SECRET: 'a'.repeat(32),
        AUTHWALL_SEED: 'ann:pass1234',
        AUTHWALL_TRUST_PROXY: 'loopback',
        LISTEN: '127.0.0.1',
        PORT: String(port),
    };
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: 'ignore'});
    const url = `http://127.0.0.1:${port}`;
    await health_wait(url, child);
    return {
        url,
        [Symbol.asyncDispose]: async function () {
            child.kill('SIGTERM');
            await new Promise(v => child.exitCode === null ? child.once('close', v) : v());
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
}

async function health_wait(url, child)
{
    for (let i = 0; i < 300; i++) {
        const response = await fetch(`${url}/auth/health`).catch(() => null);
        if (response?.status === 200) {
            return;
        }
        if (child.exitCode !== null) {
            throw new Error(`Authwall exited with ${child.exitCode}`);
        }
        await new Promise(v => setTimeout(v, 100));
    }
    throw new Error('Authwall did not answer its health check');
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

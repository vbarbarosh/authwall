const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');
const TOO_MANY = 'Too many requests, please try again later';
const WRONG = 'Invalid username or password';

// See ipv6_network_guesses_are_stopped_at_the_limit.md.
describe('IPv6 network guesses are stopped at the limit | stories', function () {

    this.timeout(30000);

    it('stops the eleventh guess from one IPv6 /64, and lets another network guess', async function () {
        await using authwall = await start_authwall();
        const errors = [];
        for (let i = 1; i <= 11; i++) {
            errors.push(await sign_in_guess(authwall, `2001:db8:1:2::${i.toString(16)}`));
        }
        assert.deepStrictEqual(errors, [...Array(10).fill(WRONG), TOO_MANY]);
        assert.strictEqual(await sign_in_guess(authwall, '2001:db8:1:3::1'), WRONG);
    });

    it('stops the eleventh guess from one address written with ports', async function () {
        await using authwall = await start_authwall();
        const errors = [];
        for (let i = 1; i <= 11; i++) {
            errors.push(await sign_in_guess(authwall, `198.51.100.9:${1000 + i}`));
        }
        assert.deepStrictEqual(errors, [...Array(10).fill(WRONG), TOO_MANY]);
        assert.strictEqual(await sign_in_guess(authwall, '198.51.100.10:1000'), WRONG);
    });

});

// Authwall behind one proxy on this machine, its limits on, with Ann.
async function start_authwall()
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-limits-'));
    const port = await find_free_port();
    const env = {
        AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`,
        AUTHWALL_LOGGER: 'stdout',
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

// One wrong password for Ann from this address, as a proxy in front would
// write it; the words the sign-in page then shows.
async function sign_in_guess(authwall, address)
{
    const headers = {'X-Forwarded-For': address};
    const status = await fetch(`${authwall.url}/auth/status`, {headers});
    const cookie = status.headers.getSetCookie().map(v => v.split(';')[0]).join('; ');
    const {csrf_token} = await status.json();
    await fetch(`${authwall.url}/auth/sign-in`, {
        method: 'POST',
        headers: {...headers, 'Content-Type': 'application/json', Cookie: cookie},
        body: JSON.stringify({username: 'ann', password: 'not-her-password', _csrf: csrf_token}),
        redirect: 'manual',
    });
    const after = await fetch(`${authwall.url}/auth/status`, {headers: {...headers, Cookie: cookie}});
    return (await after.json()).error;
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

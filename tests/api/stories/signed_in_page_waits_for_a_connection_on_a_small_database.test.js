const assert = require('assert');
const child_process = require('child_process');
const http = require('http');
const make_knex = require('knex');
const net = require('net');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');
const CONNECTIONS_ALLOWED = 3;
const PAGE_REQUESTS = 30;

// See signed_in_page_waits_for_a_connection_on_a_small_database.md.
// PostgreSQL and MySQL, on a database of their own whose user is allowed 3
// connections, Authwall started on it.
describe('Signed-in page waits for a connection on a small database | stories', function () {

    this.timeout(60000);

    before(function () {
        if (!/^(postgres(ql)?|mysql):/.test(process.env.AUTHWALL_DB ?? '')) {
            this.skip();
        }
    });

    it('brings each of the 30 requests of Paula\'s page to the app', async function () {
        await using database = await make_small_database();
        await using app = await start_app();
        await using authwall = await start_authwall(database.url, app.url);
        const browser = make_browser(authwall.url);
        const {csrf_token} = await (await browser.request('GET', '/auth/status')).json();
        await browser.request('POST', '/auth/sign-up', {username: 'paula', password: 'Pass-1174', password_confirm: 'Pass-1174', _csrf: csrf_token});
        for (let round = 1; round <= 2; round++) {
            const answers = await Promise.all(Array.from({length: PAGE_REQUESTS}, (_, i) => browser.page(`/report/${i}`)));
            assert.deepStrictEqual(answers, Array(PAGE_REQUESTS).fill('200 the app'), `round ${round}`);
        }
    });

    it('names a wrong password at the first attempt of the start', async function () {
        await using database = await make_small_database();
        const url = new URL(database.url);
        url.password = 'not-the-password';
        const started = Date.now();
        const line = await first_wait_line(url.href);
        assert.ok(/password authentication failed|Access denied/.test(line), line);
        assert.ok(Date.now() - started < 15000, `${Date.now() - started}ms`);
    });

});

// A database of its own, owned by a user of its own allowed 3 connections;
// the suite's user is the administrator, who has no such limit.
async function make_small_database()
{
    const mysql = process.env.AUTHWALL_DB.startsWith('mysql:');
    const name = `authwall_small_${process.pid}`;
    const password = 'small-pass';
    const admin = make_knex({client: mysql ? 'mysql2' : 'pg', connection: process.env.AUTHWALL_DB});
    async function drop() {
        if (mysql) {
            await admin.raw(`DROP DATABASE IF EXISTS ${name}`);
            await admin.raw(`DROP USER IF EXISTS '${name}'@'%'`);
        }
        else {
            await admin.raw(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
            await admin.raw(`DROP ROLE IF EXISTS ${name}`);
        }
    }
    await drop();
    if (mysql) {
        await admin.raw(`CREATE DATABASE ${name}`);
        await admin.raw(`CREATE USER '${name}'@'%' IDENTIFIED BY '${password}' WITH MAX_USER_CONNECTIONS ${CONNECTIONS_ALLOWED}`);
        await admin.raw(`GRANT ALL ON ${name}.* TO '${name}'@'%'`);
    }
    else {
        await admin.raw(`CREATE ROLE ${name} LOGIN PASSWORD '${password}' CONNECTION LIMIT ${CONNECTIONS_ALLOWED}`);
        await admin.raw(`CREATE DATABASE ${name} OWNER ${name}`);
    }
    const url = new URL(process.env.AUTHWALL_DB);
    url.username = name;
    url.password = password;
    url.pathname = `/${name}`;
    return {
        url: url.href,
        [Symbol.asyncDispose]: async function () {
            await drop();
            await admin.destroy();
        },
    };
}

// The app behind Authwall: every page is "the app".
async function start_app()
{
    const server = http.createServer(function (req, res) {
        res.end('the app');
    });
    await promisify(v => server.listen(0, '127.0.0.1', v));
    return {
        url: `http://127.0.0.1:${server.address().port}`,
        [Symbol.asyncDispose]: async function () {
            server.closeAllConnections();
            await promisify(v => server.close(v));
        },
    };
}

// A browser: its cookie kept from one answer to the next.
function make_browser(base_url)
{
    let cookie = '';
    return {
        request: async function (method, url, body = null) {
            const headers = {accept: 'application/json'};
            if (cookie) {
                headers.cookie = cookie;
            }
            if (body) {
                headers['content-type'] = 'application/json';
            }
            const response = await fetch(base_url + url, {method, redirect: 'manual', headers, body: body && JSON.stringify(body)});
            for (const set_cookie of response.headers.getSetCookie()) {
                cookie = set_cookie.split(';')[0];
            }
            return response;
        },
        // A page of the app: its status and text, or where it was sent.
        page: async function (url) {
            const response = await fetch(base_url + url, {redirect: 'manual', headers: {cookie, accept: 'text/html'}});
            return `${response.status} ${response.headers.get('location') ?? await response.text()}`;
        },
    };
}

function authwall_env(authwall_db, port, upstream_url)
{
    const out = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    Object.assign(out, {AUTHWALL_DB: authwall_db, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`, AUTHWALL_UPSTREAM_URL: upstream_url, AUTHWALL_SIGN_UP: 'on', AUTHWALL_RATE_LIMITING: 'off'});
    return out;
}

// Authwall started on this database until its health check answers, ended
// when disposed.
async function start_authwall(authwall_db, upstream_url)
{
    const port = await find_free_port();
    const url = `http://127.0.0.1:${port}`;
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: authwall_env(authwall_db, port, upstream_url), stdio: 'ignore'});
    const out = {
        url,
        [Symbol.asyncDispose]: async function () {
            child.kill('SIGKILL');
        },
    };
    for (let i = 0; i < 200; i++) {
        const response = await fetch(`${url}/auth/health`).catch(() => null);
        if (response?.status === 200) {
            return out;
        }
        await promisify(v => setTimeout(v, 100));
    }
    child.kill('SIGKILL');
    throw new Error('Authwall did not start');
}

// The line of the start's first wait for its database, the start then
// ended.
async function first_wait_line(authwall_db)
{
    const port = await find_free_port();
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: authwall_env(authwall_db, port, 'http://127.0.0.1:9')});
    let output = '';
    try {
        return await new Promise(function (resolve, reject) {
            child.stdout.on('data', function (chunk) {
                output += chunk;
                const line = output.split('\n').find(v => v.includes('not ready (attempt 1/'));
                if (line) {
                    resolve(line);
                }
            });
            child.on('exit', () => reject(new Error(`The start ended without waiting:\n${output}`)));
        });
    }
    finally {
        child.kill('SIGKILL');
    }
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

const assert = require('assert');
const child_process = require('child_process');
const make_knex = require('knex');
const net = require('net');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');

// See sign_in_goes_on_past_the_last_session_id.md. PostgreSQL and MySQL, on
// a database of their own: the ids are moved, and Authwall started on it.
describe('Sign-in goes on past the last session id | stories', function () {

    this.timeout(60000);

    before(function () {
        if (!/^(postgres(ql)?|mysql):/.test(process.env.AUTHWALL_DB ?? '')) {
            this.skip();
        }
    });

    for (const {title, next_id} of [
        {title: 'once an integer id is spent', next_id: v => (v ? 4294967295 : 2147483647)},
        {title: 'with the ids far from the end', next_id: () => 1000000},
    ]) {
        it(`signs Paula up and keeps her signed in ${title}`, async function () {
            await using database = await make_database();
            await database.next_session_id(next_id(database.mysql));
            await using authwall = await start_authwall(database.url);
            // A stranger's visit before Paula's: on MySQL the last id is
            // handed out again while no row holds it.
            await fetch(`${authwall.url}/auth/status`);
            const browser = make_browser(authwall.url);
            const {csrf_token} = await (await browser.request('GET', '/auth/status')).json();
            await browser.request('POST', '/auth/sign-up', {username: 'paula', password: 'Pass-1174', password_confirm: 'Pass-1174', _csrf: csrf_token});
            const status = await (await browser.request('GET', '/auth/status')).json();
            assert.strictEqual(status.authenticated, true, JSON.stringify(status));
        });
    }

});

// A database of its own, migrated by the Authwall started on it.
async function make_database()
{
    const mysql = process.env.AUTHWALL_DB.startsWith('mysql:');
    const name = `authwall_ids_${process.pid}`;
    // Its own connection: CREATE DATABASE cannot run inside the suite's
    // transaction.
    const admin = make_knex({client: mysql ? 'mysql2' : 'pg', connection: process.env.AUTHWALL_DB});
    const drop = mysql ? `DROP DATABASE IF EXISTS ${name}` : `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`;
    await admin.raw(drop);
    await admin.raw(`CREATE DATABASE ${name}`);
    const url = new URL(process.env.AUTHWALL_DB);
    url.pathname = `/${name}`;
    return {
        mysql,
        url: url.href,
        // The id the next sessions row takes: the migrations run first.
        next_session_id: async function (id) {
            const child = child_process.spawnSync(process.execPath, ['bin/migrate'], {cwd: ROOT, env: {...process.env, AUTHWALL_DB: url.href}, encoding: 'utf8'});
            assert.strictEqual(child.status, 0, child.stderr);
            const db = make_knex({client: mysql ? 'mysql2' : 'pg', connection: url.href});
            await db.raw(mysql ? `ALTER TABLE sessions AUTO_INCREMENT = ${id}` : `ALTER SEQUENCE sessions_id_seq RESTART WITH ${id}`);
            await db.destroy();
        },
        [Symbol.asyncDispose]: async function () {
            await admin.raw(drop);
            await admin.destroy();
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
    };
}

// Authwall started on this database until its health check answers, ended
// when disposed.
async function start_authwall(authwall_db)
{
    const port = await find_free_port();
    const url = `http://127.0.0.1:${port}`;
    const env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    Object.assign(env, {AUTHWALL_DB: authwall_db, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port),
        AUTHWALL_PUBLIC_URL: url, AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:9', AUTHWALL_SIGN_UP: 'on', AUTHWALL_RATE_LIMITING: 'off'});
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env, stdio: 'ignore'});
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

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

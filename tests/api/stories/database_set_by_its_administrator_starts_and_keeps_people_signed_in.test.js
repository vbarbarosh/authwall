const assert = require('assert');
const child_process = require('child_process');
const hold_port = require('../../hold_port');
const mysql = require('mysql2/promise');
const path = require('path');
const wait_for_authwall_ready = require('../../wait_for_authwall_ready');

const {Client} = require('pg');

const ROOT = path.resolve(__dirname, '../../..');
const COPIES = 4;
const DB = process.env.AUTHWALL_DB ?? '';

// See database_set_by_its_administrator_starts_and_keeps_people_signed_in.md.
describe('Database set by its administrator starts and keeps people signed in | stories', function () {

    this.timeout(60000);

    describe('MySQL', function () {

        let root = null;
        let mode_before = null;
        let messages_before = null;

        beforeEach(async function () {
            if (!DB.startsWith('mysql://')) {
                this.skip();
            }
            // The key allowed, as in knexfile.js: this connection may be the
            // account's first after its password left the server's cache.
            root = await mysql.createConnection({uri: DB, allowPublicKeyRetrieval: true});
            [[{mode_before, messages_before}]] = await root.query('SELECT @@GLOBAL.sql_mode AS mode_before, @@GLOBAL.lc_messages AS messages_before');
            await root.query('DROP DATABASE IF EXISTS aw_sql_mode');
            await root.query('CREATE DATABASE aw_sql_mode');
        });

        afterEach(async function () {
            if (root) {
                await root.query('SET GLOBAL sql_mode = ?, GLOBAL lc_messages = ?', [mode_before, messages_before]);
                await root.query('DROP DATABASE IF EXISTS aw_sql_mode');
                await root.end();
                root = null;
            }
        });

        it('keeps a sign-up signed in with NO_BACKSLASH_ESCAPES in the server\'s sql_mode, and leaves the mode to the server', async function () {
            await root.query('SET GLOBAL sql_mode = ?', [`${mode_before},NO_BACKSLASH_ESCAPES`]);
            const [[{mode}]] = await root.query('SELECT @@GLOBAL.sql_mode AS mode');
            const url = new URL(DB);
            url.pathname = '/aw_sql_mode';
            assert.strictEqual(await sign_up_then_status(url.href), true);
            const [[{mode_after}]] = await root.query('SELECT @@GLOBAL.sql_mode AS mode_after');
            assert.strictEqual(mode_after, mode);
        });

        it(`starts ${COPIES} copies together on an empty database with the server's messages in German`, async function () {
            await root.query('SET GLOBAL lc_messages = \'de_DE\'');
            const url = new URL(DB);
            url.pathname = '/aw_sql_mode';
            assert.deepStrictEqual(await copies_start_together(url.href, COPIES), Array(COPIES).fill(true));
        });

        it('keeps a sign-up signed in with the server\'s own sql_mode', async function () {
            const url = new URL(DB);
            url.pathname = '/aw_sql_mode';
            assert.strictEqual(await sign_up_then_status(url.href), true);
        });

        it('starts on a server that has no password in its cache, as after its restart, on a connection without TLS', async function () {
            // Empties the cache MySQL 8 keeps of the passwords it has checked:
            // the account's next sign-in is the whole exchange, public key and all.
            await root.query('FLUSH PRIVILEGES');
            const url = new URL(DB);
            url.pathname = '/aw_sql_mode';
            assert.strictEqual(await sign_up_then_status(url.href), true);
        });

    });

    describe('PostgreSQL', function () {

        before(function () {
            if (!/^postgres(ql)?:/.test(DB)) {
                this.skip();
            }
        });

        it('keeps a sign-up signed in whatever DateStyle the database has, and leaves it to the database', async function () {
            for (const date_style of ['SQL, DMY', 'German, DMY', 'Postgres, MDY', 'ISO, DMY']) {
                await using database = await make_database('DateStyle', date_style);
                assert.strictEqual(await sign_up_then_status(database.url), true, date_style);
                assert.strictEqual(await database.setting(), date_style);
            }
        });

        it('starts and keeps a sign-up signed in with standard_conforming_strings off, and leaves it to the database', async function () {
            // From PostgreSQL 19 on nobody can set it off: the server
            // answers "non-standard string literals are not supported".
            if (await postgres_version_num() >= 190000) {
                this.skip();
            }
            await using database = await make_database('standard_conforming_strings', 'off');
            assert.strictEqual(await sign_up_then_status(database.url), true);
            assert.strictEqual(await database.setting(), 'off');
        });

    });

});

// Starts Authwall on the database, signs a person up and asks /auth/status
// twice, as the next pages do: whether the second still says signed in.
async function sign_up_then_status(db)
{
    const port = await hold_port();
    await using _ = await start(port, db);
    const client = make_client(`http://127.0.0.1:${port}`);
    const {csrf_token} = await client.request('GET', '/auth/status').then(v => v.json());
    await client.request('POST', '/auth/sign-up', {username: 'mallow', password: 'Pass-1081', password_confirm: 'Pass-1081', _csrf: csrf_token});
    await client.request('GET', '/auth/status');
    const status = await client.request('GET', '/auth/status');
    assert.strictEqual(status.status, 200);
    return (await status.json()).authenticated;
}

// A browser of one cookie, Authwall's session.
function make_client(base)
{
    let cookie = '';
    return {
        request: async function (method, url, body) {
            const headers = {};
            if (cookie) {
                headers.Cookie = cookie;
            }
            if (body) {
                headers['Content-Type'] = 'application/json';
            }
            const res = await fetch(`${base}${url}`, {method, redirect: 'manual', headers, body: body ? JSON.stringify(body) : undefined});
            for (const v of res.headers.getSetCookie()) {
                cookie = v.split(';')[0];
            }
            return res;
        },
    };
}

// The server's version as one number: 190000 for 19.0.
async function postgres_version_num()
{
    const client = new Client({connectionString: DB});
    await client.connect();
    try {
        const {rows} = await client.query('SHOW server_version_num');
        return Number(rows[0].server_version_num);
    }
    finally {
        await client.end();
    }
}

// A database of its own, made with one setting as its administrator sets it.
async function make_database(name_of_setting, value)
{
    const name = `authwall_ds_${process.pid}`;
    // Its own connection: CREATE DATABASE cannot run inside the suite's transaction.
    const admin = new Client({connectionString: DB});
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.query(`ALTER DATABASE ${name} SET ${name_of_setting} = '${value}'`);
    const url = new URL(DB);
    url.pathname = `/${name}`;
    return {
        url: url.toString(),
        // The setting a new connection of another client gets.
        setting: async function () {
            const other = new Client({connectionString: url.toString()});
            await other.connect();
            const {rows} = await other.query(`SHOW ${name_of_setting}`);
            await other.end();
            return Object.values(rows[0])[0];
        },
        [Symbol.asyncDispose]: async function () {
            await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
            await admin.end();
        },
    };
}

// Starts copies of Authwall on the database at once: whether each says it
// listens.
async function copies_start_together(db, count)
{
    const ports = [];
    for (let i = 0; i < count; ++i) {
        ports.push(await hold_port());
    }
    const runs = await Promise.allSettled(ports.map(v => start(v, db)));
    for (const run of runs.filter(v => v.status === 'fulfilled')) {
        await run.value[Symbol.asyncDispose]();
    }
    return runs.map(v => v.status === 'fulfilled');
}

async function start(port, db)
{
    const env = {AUTHWALL_DB: db, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`, AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:9', AUTHWALL_SIGN_UP: 'on', AUTHWALL_RATE_LIMITING: '0'};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: ['ignore', 'pipe', 'ignore']});
    const out = {[Symbol.asyncDispose]: () => child.kill('SIGKILL')};
    if (await wait_for_authwall_ready(child)) {
        return out;
    }
    child.kill('SIGKILL');
    throw new Error('Authwall did not start');
}

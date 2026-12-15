const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const http = require('http');
const knex = require('knex');
const knexfile = require('../../../knexfile');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const DAY_MS = 24*60*60*1000;
const REFUSAL = 'The database refused the trim';
const ROOT = path.resolve(__dirname, '../../..');
const STRANGERS = 1000*1000 + 1;

// See refused_trim_stops_nothing.md. Authwall runs as a process of its
// own, on its own SQLite file, with Sentry at a server that keeps every
// event it is sent.
describe('Refused trim stops nothing | stories', function () {

    let dir;

    // Ben's Authwall made its database at an earlier start; a flood left
    // one stranger's session past the cap, and the database refuses
    // deleting a stranger's session
    beforeEach(async function () {
        this.timeout(30000);
        dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-refused-trim-'));
        const authwall = await start_authwall(dir, null);
        await authwall.stop();
        const db = knex({...knexfile.sqlite, connection: {filename: path.join(dir, 'db.sqlite3')}});
        await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
        await sessions_fill_past_the_cap(db);
        await sessions_trim_refuse(db);
    });

    afterEach(async function () {
        await fs.rm(dir, {recursive: true, force: true});
    });

    it('starts, goes on answering, and tells Ben\'s log and Sentry of the refused trim', async function () {
        this.timeout(20000);
        const sentry = await start_sentry();
        const authwall = await start_authwall(dir, sentry.server);
        try {
            await log_wait(authwall.log, REFUSAL);
            await events_wait(sentry, 1);
            // An error left uncaught ends the process within a moment
            await new Promise(v => setTimeout(v, 2000));
            assert.strictEqual((await fetch(`${authwall.url}/auth/health`)).status, 200);
            assert.strictEqual(authwall.child.exitCode, null);
        }
        finally {
            await authwall.stop();
            sentry.server.close();
        }
        assert.ok(log_errors(authwall.log).some(v => v.includes(REFUSAL)), 'the log tells of the refused trim');
        assert.ok(sentry.events.some(v => v.includes(REFUSAL)), 'Sentry hears of the refused trim');
    });

    it('starts and goes on answering with Sentry off, the log telling of the refused trim', async function () {
        this.timeout(20000);
        const authwall = await start_authwall(dir, null);
        try {
            await log_wait(authwall.log, REFUSAL);
            // An error left uncaught ends the process within a moment
            await new Promise(v => setTimeout(v, 2000));
            assert.strictEqual((await fetch(`${authwall.url}/auth/health`)).status, 200);
            assert.strictEqual(authwall.child.exitCode, null);
        }
        finally {
            await authwall.stop();
        }
        assert.ok(log_errors(authwall.log).some(v => v.includes(REFUSAL)), 'the log tells of the refused trim');
    });

});

// One stranger's session more than the cap, all used an hour ago and
// expiring a day after, so that the retention removes none of them
async function sessions_fill_past_the_cap(db)
{
    const used_ms = Date.now() - 60*60*1000;
    const sql = `
        WITH RECURSIVE
            n(i) AS (
                SELECT 1
                UNION ALL
                SELECT i + 1 FROM n WHERE i < ?
            )
        INSERT INTO
            sessions (uid, user_id, ip, ua, custom, created_at, updated_at, last_seen_at, expires_at)
        SELECT
            'awsess_stranger' || i, NULL, '203.0.113.9', 'flood', '{}', ?, ?, ?, ?
        FROM
            n
    `;
    await db.raw(sql, [STRANGERS, used_ms, used_ms, used_ms, used_ms + DAY_MS]);
}

// The database refuses deleting a stranger's session, as a database that
// refuses the trim would
async function sessions_trim_refuse(db)
{
    await db.raw(`
        CREATE TRIGGER sessions_trim_refused
        BEFORE DELETE ON sessions
        FOR EACH ROW WHEN OLD.user_id IS NULL
        BEGIN
            SELECT RAISE(ABORT, '${REFUSAL}');
        END
    `);
}

// A Sentry that keeps the message of every event it is sent
async function start_sentry()
{
    const events = [];
    const server = http.createServer(function (req, res) {
        let body = '';
        req.on('data', v => body += v).on('end', function () {
            for (const values of body.split('\n').map(event_exceptions).filter(Boolean)) {
                events.push(values.at(-1));
            }
            res.end('{}');
        });
    });
    await promisify(v => server.listen(0, '127.0.0.1', v));
    return {server, events};
}

// Until `sentry` holds `count` events, or 5s pass
async function events_wait(sentry, count)
{
    for (let i = 0; i < 50 && sentry.events.length < count; ++i) {
        await new Promise(v => setTimeout(v, 100));
    }
}

// Until `log` holds `text`, or 5s pass
async function log_wait(log, text)
{
    for (let i = 0; i < 50 && !log.join('').includes(text); ++i) {
        await new Promise(v => setTimeout(v, 100));
    }
}

// The lines of `log` the error handler wrote
function log_errors(log)
{
    return log.join('').split('\n').filter(v => v.includes('[error_handler] ⚠️'));
}

// Authwall on the SQLite file in `dir`, with Sentry at `sentry`, or with
// none when null, its log lines kept, once it says it listens
async function start_authwall(dir, sentry)
{
    const port = await find_free_port();
    const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`, AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:9'};
    if (sentry) {
        env.AUTHWALL_SENTRY_DSN = `http://key@127.0.0.1:${sentry.address().port}/1`;
    }
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: ['ignore', 'pipe', 'ignore']});
    const log = [];
    child.stdout.on('data', v => log.push(String(v)));
    const exited = new Promise(v => child.once('exit', v));
    await ready_wait(log, child);
    return {url: `http://127.0.0.1:${port}`, child, log, stop: () => (child.kill('SIGTERM'), exited)};
}

// Until `log` says Authwall listens; throws once `child` has exited
// without, or 10s pass
async function ready_wait(log, child)
{
    for (let i = 0; i < 100; ++i) {
        if (log.join('').includes('[authwall_ready]')) {
            return;
        }
        if (child.exitCode !== null) {
            break;
        }
        await new Promise(v => setTimeout(v, 100));
    }
    throw new Error('Authwall did not start');
}

// The messages of an envelope line's exceptions, the causes first and the
// error last, as Sentry orders them; null for any other line
function event_exceptions(line)
{
    try {
        return JSON.parse(line).exception?.values?.map(v => v.value) ?? null;
    }
    catch (error) {
        return null;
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

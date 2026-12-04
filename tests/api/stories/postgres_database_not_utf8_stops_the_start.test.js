const assert = require('assert');
const child_process = require('child_process');
const net = require('net');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const {Client} = require('pg');

const ROOT = path.resolve(__dirname, '../../..');

// See postgres_database_not_utf8_stops_the_start.md. PostgreSQL only: the
// encoding is PostgreSQL's, fixed when the database is made.
describe('PostgreSQL database not in UTF8 stops the start | stories', function () {

    this.timeout(30000);

    before(function () {
        if (!/^postgres(ql)?:/.test(process.env.AUTHWALL_DB ?? '')) {
            this.skip();
        }
    });

    it('stops the start, naming the database, its encoding and the way out', async function () {
        for (const encoding of ['LATIN1', 'SQL_ASCII']) {
            await using database = await make_database(encoding);
            const run = await start(database.url);
            assert.ok(!run.healthy && run.code !== 0, run.output.slice(-600));
            assert.ok(run.output.includes(`AUTHWALL_DB: database ${database.name} is in ${encoding}, and Authwall needs UTF8: make one with CREATE DATABASE … ENCODING 'UTF8'`), run.output.slice(-600));
            assert.strictEqual(await database.tables(), 0, encoding);
        }
    });

    it('starts on a database in UTF8', async function () {
        await using database = await make_database('UTF8');
        const run = await start(database.url);
        assert.ok(run.healthy, run.output.slice(-600));
    });

});

async function make_database(encoding)
{
    const name = `authwall_enc_${encoding.toLowerCase()}_${process.pid}`;
    // Its own connection: the suite holds each test in a transaction, and
    // CREATE DATABASE cannot run inside one.
    const admin = new Client({connectionString: process.env.AUTHWALL_DB});
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${name}`);
    await admin.query(`CREATE DATABASE ${name} ENCODING '${encoding}' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`);
    const url = new URL(process.env.AUTHWALL_DB);
    url.pathname = '/' + name;
    return {
        name,
        url: url.toString(),
        // The tables in it: none when the start stopped before the migrations.
        tables: async function () {
            const client = new Client({connectionString: url.toString()});
            await client.connect();
            const {rows} = await client.query(`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'`);
            await client.end();
            return rows[0].n;
        },
        [Symbol.asyncDispose]: async function () {
            await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
            await admin.end();
        },
    };
}

// Starts src/index.js with none of this run's AUTHWALL_ settings but the
// database; sent SIGTERM once its health check answers 200.
async function start(database_url)
{
    const port = await find_free_port();
    const env = {AUTHWALL_DB: database_url, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port)};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    return new Promise(function (resolve) {
        const chunks = [];
        let healthy = false;
        const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}});
        child.stdout.on('data', v => chunks.push(v));
        child.stderr.on('data', v => chunks.push(v));
        child.on('close', function (code, signal) {
            resolve({code: code ?? signal, healthy, output: Buffer.concat(chunks).toString()});
        });
        health_wait_tick();
        async function health_wait_tick() {
            const response = await fetch(`http://127.0.0.1:${port}/auth/health`).catch(() => null);
            if (response?.status === 200) {
                healthy = true;
                child.kill('SIGTERM');
                return;
            }
            if (child.exitCode === null) {
                setTimeout(health_wait_tick, 100);
            }
        }
    });
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

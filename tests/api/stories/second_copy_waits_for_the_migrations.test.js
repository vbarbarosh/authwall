const Database = require('better-sqlite3');
const assert = require('assert');
const child_process = require('child_process');
const config = require('../../../config');
const db_from_knexvars = require('../../../src/helpers/db_from_knexvars');
const fs = require('fs/promises');
const hold_port = require('../../hold_port');
const os = require('os');
const path = require('path');
const wait_for_authwall_ready = require('../../wait_for_authwall_ready');

const ROOT = path.resolve(__dirname, '../../..');
const COPIES = 4;
const EMPTY_DATABASE = `authwall_copies_${process.pid}`;

// The start with its 60 s of waiting taken out: bluebird's delay, which
// the wait sleeps on, answers at once.
const START_WITHOUT_DELAYS = 'require("bluebird").delay = () => Promise.resolve(); require("./src/index.js");';

// See second_copy_waits_for_the_migrations.md.
describe('Second copy waits for the migrations | stories', function () {

    this.timeout(60000);

    it('comes up once the lock another copy holds is let go', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'db.sqlite3');
        knex_tables_make_locked(file);
        const run = await run_authwall(['src/index.js'], `sqlite://${file}`, () => lock_release(file));
        assert.ok(run.healthy, format_run_output(run));
        assert.ok(run.output.includes('⏳ Another copy is applying migrations (attempt 1/60)'), format_run_output(run));
    });

    // On the suite's own engine: a database of its own, empty, made on a
    // connection of its own, since the start runs in other processes.
    it(`${COPIES} copies started together on an empty database all come up`, async function () {
        await using database = await make_empty_database();
        const runs = [];
        for (let i = 0; i < COPIES; ++i) {
            runs.push(run_authwall(['src/index.js'], database.url));
        }
        for (const run of await Promise.all(runs)) {
            assert.ok(run.healthy, format_run_output(run));
        }
    });

    // On PostgreSQL a create that comes just after another copy's may find
    // the row type of its table made and the table not: now and then in the
    // race above, every time with a type of that name made beforehand.
    it('waits while PostgreSQL says the row type of knex\'s table already exists', async function () {
        if (config.knexvars.custom.name !== 'postgres') {
            this.skip();
        }
        await using database = await make_empty_database();
        const db = db_from_knexvars({...config.knexvars, connection: database.url});
        await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
        await db.raw('CREATE TYPE knex_migrations AS ENUM ()');
        const run = await run_authwall(['src/index.js'], database.url, type_drop);
        assert.ok(run.healthy, format_run_output(run));
        assert.ok(/Another copy is applying migrations \(attempt 1\/60\) - .* type .*knex_migrations.* already exists/.test(run.output), format_run_output(run));

        async function type_drop() {
            await db.raw('DROP TYPE knex_migrations');
        }
    });

    // On the suite's own engine: knex makes its lock table's row when it
    // finds the table empty, and two copies that find it empty at once make
    // two (CI #75); knex then never takes the lock, which wants one row.
    it('a lock row made twice by two copies at once is cut to one, and the start comes up', async function () {
        await using database = await make_empty_database();
        await knex_tables_make_with_two_lock_rows(database.url);
        const run = await run_authwall(['-e', START_WITHOUT_DELAYS], database.url);
        assert.ok(run.healthy, format_run_output(run));
        assert.ok(run.output.includes('🔧 knex_migrations_lock had 2 rows, made by two copies at once: kept the first'), format_run_output(run));
    });

    it('a lock held past the wait stops the start, naming it and how to release it', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'db.sqlite3');
        knex_tables_make_locked(file);
        const run = await run_authwall(['-e', START_WITHOUT_DELAYS], `sqlite://${file}`);
        assert.ok(!run.healthy && (run.code !== 0), format_run_output(run));
        assert.ok(run.output.includes('⏳ Another copy is applying migrations (attempt 59/60)'), format_run_output(run));
        assert.ok(run.output.includes('The migrations lock is still held after 60 s: another copy is applying migrations, or one stopped in the middle of them; once no other copy is starting, release it with UPDATE knex_migrations_lock SET is_locked = 0'), format_run_output(run));
    });

    // On MySQL the start waits for the lock by name a copy at work holds:
    // here a connection of the test holds it. A node of a Galera cluster
    // takes none (migrations_run_in_turn.js).
    it('on MySQL, a lock by name held past the wait stops the start, saying to start again', async function () {
        if (!await is_plain_mysql()) {
            this.skip();
        }
        await using database = await make_empty_database();
        const db = db_from_knexvars({...config.knexvars, connection: database.url});
        const connection = await db.client.acquireRawConnection();
        await using _ = {[Symbol.asyncDispose]: () => db.client.destroyRawConnection(connection).then(() => db.destroy())};
        await db.first(db.raw('GET_LOCK(?, 0) AS taken', [`authwall_migrations:${EMPTY_DATABASE}`])).connection(connection);
        const run = await run_authwall(['-e', START_WITHOUT_DELAYS], database.url);
        assert.ok(!run.healthy && (run.code !== 0), format_run_output(run));
        assert.ok(run.output.includes(`⏳ Another copy is applying migrations (attempt 59/60) - The lock by name authwall_migrations:${EMPTY_DATABASE} is held`), format_run_output(run));
        assert.ok(run.output.includes(`The migrations lock is still held after 60 s: another copy is applying migrations, so start this one again once that one is up; with no other copy running, MySQL still keeps the connection of one that went down: SELECT IS_USED_LOCK('authwall_migrations:${EMPTY_DATABASE}') gives its id, and KILL with that id ends it`), format_run_output(run));
    });

});

// For an assertion's message: the last 600 characters of a run's log, and
// all it wrote to stderr, where a start that fails prints its error. The
// last 600 of both together were that error's stack and fields alone, the
// statement and the database's words cut off.
function format_run_output(run)
{
    return `${run.stdout.slice(-600)}\n${run.stderr}`;
}

// MySQL, and not a node of a Galera cluster, such as Percona XtraDB
// Cluster or MariaDB Galera Cluster: there a start takes no lock by name.
async function is_plain_mysql()
{
    if (config.knexvars.custom.name !== 'mysql') {
        return false;
    }
    const db = db_from_knexvars(config.knexvars);
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    const [rows] = await db.raw('SHOW VARIABLES LIKE \'wsrep_on\'');
    return (rows[0]?.Value !== 'ON');
}

// knex's two tables, no migration applied yet, the lock held as another
// copy holds it while it applies them.
function knex_tables_make_locked(file)
{
    const sqlite = new Database(file);
    sqlite.exec('CREATE TABLE knex_migrations (id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT, name VARCHAR(255), batch INTEGER, migration_time DATETIME)');
    sqlite.exec('CREATE TABLE knex_migrations_lock (`index` INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT, is_locked INTEGER)');
    sqlite.exec('INSERT INTO knex_migrations_lock (is_locked) VALUES (1)');
    sqlite.close();
}

// knex's two tables on the database at this url, no migration applied yet,
// and two rows in the lock table, unlocked, as two copies make them at once.
async function knex_tables_make_with_two_lock_rows(url)
{
    const knexvars = url.startsWith('sqlite://') ? {...config.knexvars, connection: {filename: url.slice('sqlite://'.length)}} : {...config.knexvars, connection: url};
    const db = db_from_knexvars(knexvars);
    try {
        await db.schema.createTable('knex_migrations', function (table) {
            table.increments();
            table.string('name');
            table.integer('batch');
            table.timestamp('migration_time');
        });
        await db.schema.createTable('knex_migrations_lock', function (table) {
            table.increments('index').primary();
            table.integer('is_locked');
        });
        await db('knex_migrations_lock').insert([{is_locked: 0}, {is_locked: 0}]);
    }
    finally {
        await db.destroy();
    }
}

function lock_release(file)
{
    const sqlite = new Database(file);
    sqlite.exec('UPDATE knex_migrations_lock SET is_locked = 0');
    sqlite.close();
}

// A SQLite file in a folder of its own, or a database of its own beside
// the suite's on MySQL or PostgreSQL, dropped when disposed.
async function make_empty_database()
{
    if (config.knexvars.custom.name === 'sqlite') {
        const dir = await make_temp_dir();
        return {
            url: `sqlite://${path.join(dir.path, 'db.sqlite3')}`,
            [Symbol.asyncDispose]: () => dir[Symbol.asyncDispose](),
        };
    }
    const db = db_from_knexvars(config.knexvars);
    // PostgreSQL drops a database only with nobody connected to it.
    const drop_sql = (config.knexvars.custom.name === 'postgres') ? 'DROP DATABASE IF EXISTS ?? WITH (FORCE)' : 'DROP DATABASE IF EXISTS ??';
    await db.raw(drop_sql, [EMPTY_DATABASE]);
    await db.raw('CREATE DATABASE ??', [EMPTY_DATABASE]);
    const url = new URL(process.env.AUTHWALL_DB);
    url.pathname = `/${EMPTY_DATABASE}`;
    return {
        url: url.href,
        [Symbol.asyncDispose]: async function () {
            await db.raw(drop_sql, [EMPTY_DATABASE]);
            await db.destroy();
        },
    };
}

async function make_temp_dir()
{
    const dir_path = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-copies-'));
    return {
        path: dir_path,
        [Symbol.asyncDispose]: async function () {
            await fs.rm(dir_path, {recursive: true, force: true});
        },
    };
}

// Authwall started with none of this run's AUTHWALL_ settings, only the
// database's, and sent SIGTERM once it says it listens. on_wait is called
// when it says it waits for another copy, however long it took to get there:
// what it waits for was let go by the clock, before a slow start met it.
async function run_authwall(args, authwall_db, on_wait = null)
{
    const port = await hold_port();
    const env = {AUTHWALL_DB: authwall_db, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port)};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    return new Promise(function (resolve) {
        let healthy = false;
        let is_waiting = false;

        const stdout_chunks = [];
        const stderr_chunks = [];
        const child = child_process.spawn(process.execPath, args, {cwd: ROOT, env: {...clean_env, ...env}});
        child.stdout.on('data', function (chunk) {
            stdout_chunks.push(chunk);
            if (on_wait && !is_waiting && Buffer.concat(stdout_chunks).includes('⏳ Another copy is applying migrations (attempt 1/60)')) {
                is_waiting = true;
                on_wait();
            }
        });
        child.stderr.on('data', v => stderr_chunks.push(v));
        child.on('close', function (code, signal) {
            const stdout = Buffer.concat(stdout_chunks).toString();
            const stderr = Buffer.concat(stderr_chunks).toString();
            resolve({code: code ?? signal, healthy, output: `${stdout}${stderr}`, stdout, stderr});
        });
        wait_for_ready();
        async function wait_for_ready() {
            healthy = await wait_for_authwall_ready(child);
            if (healthy) {
                child.kill('SIGTERM');
            }
        }
    });
}

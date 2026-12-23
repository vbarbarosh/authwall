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
const EMPTY_DATABASE = `authwall_stopped_${process.pid}`;

// The start, killed with SIGKILL as it is about to send the first
// statement whose SQL matches KILL_AT: knex's query event comes before the
// statement leaves.
const START_KILLED_AT = `
    const knex = require('knex');
    const kill_at = new RegExp(process.env.KILL_AT);
    function knex_killed_at(config) {
        const db = knex(config);
        db.on('query', function (query) {
            if (kill_at.test(query.sql)) {
                process.kill(process.pid, 'SIGKILL');
            }
        });
        return db;
    }
    require.cache[require.resolve('knex')].exports = Object.assign(knex_killed_at, knex);
    require('./src/index.js');
`;

// The start, killed with SIGKILL before the KILL_AT_N-th statement of the
// migration NEWEST_MIGRATION's own, knex's not counted, or after its last
// statement, before knex records it; or before the KILL_DOWN_AT_N-th
// statement of that migration's down, as a start that takes it back runs
// it, or after its last one, before the lock is released. 0 kills nothing:
// the counts are written once the up or the down is done.
const START_KILLED_IN_NEWEST = `
    let count = null;
    let down_count = null;

    const knex = require('knex');
    const path = require('path');
    const kill_at = Number(process.env.KILL_AT_N);
    const kill_down_at = Number(process.env.KILL_DOWN_AT_N);
    const newest = require(path.resolve('db/migrations', process.env.NEWEST_MIGRATION));
    const newest_down = newest.down;
    newest.down = async function (knex) {
        down_count = 0;
        await newest_down(knex);
        console.log(\`[newest_down_statements] \${down_count}\`);
    };
    function newest_before(trx, [migration]) {
        if (migration.file === process.env.NEWEST_MIGRATION) {
            count = 0;
        }
    }
    function newest_after(trx, [migration]) {
        if (migration.file === process.env.NEWEST_MIGRATION) {
            console.log(\`[newest_migration_statements] \${count}\`);
            if (count + 1 === kill_at) {
                process.kill(process.pid, 'SIGKILL');
            }
            count = null;
        }
    }
    function knex_killed_in_newest(config) {
        const migrations = {...config.migrations, beforeEach: newest_before, afterEach: newest_after};
        const db = knex({...config, migrations});
        db.on('query', function () {
            if ((count !== null) && (++count === kill_at)) {
                process.kill(process.pid, 'SIGKILL');
            }
            if ((down_count !== null) && (++down_count === kill_down_at)) {
                process.kill(process.pid, 'SIGKILL');
            }
        });
        return db;
    }
    require.cache[require.resolve('knex')].exports = Object.assign(knex_killed_in_newest, knex);
    require('./src/index.js');
`;

// How each engine refuses a table made twice.
const TABLE_EXISTS_WORDS = {
    mysql: 'Table \'users\' already exists',
    postgres: 'relation "users" already exists',
    sqlite: 'table `users` already exists',
};

// Where a start is stopped: between two statements of a migration that adds
// a column, between a new table and its keys, and after a migration's last
// statement, before knex records it. Each engine's SQL matches.
const KILL_POINTS = [
    {title: 'in the middle of a migration that adds a column', kill_at: 'primary_at = verified_at', taken_back: '20260929120000_user_identities__primary_at.js'},
    {title: 'between a new table and its keys', kill_at: 'users_slug_unique', taken_back: '20260313193224_users.js'},
    {title: 'after a migration\'s last statement, before knex records it', kill_at: '^insert into .knex_migrations. ', taken_back: '20260313193224_users.js'},
];

// Where the start after it is stopped too, on MySQL, while it takes the
// users table back: before its drop, and after it, before the lock is
// released. The start after that one takes back what is left.
const SECOND_KILL_POINTS = [
    {title: 'before it takes the migration back', kill_at: '^drop table .users.$', line: '20260313193224_users.js taken back, released'},
    {title: 'after it took the migration back, before it released the lock', kill_at: 'set .is_locked. = \\? where not', line: 'nothing to take back, released'},
];

// See start_stopped_mid_migration_comes_up_next_time.md. A Galera node
// takes no turn and takes nothing back (migrations_run_in_turn.js): the
// cases of a start stopped are skipped there, and one case of its own runs.
describe('Start stopped mid-migration comes up next time | stories', function () {

    this.timeout(90000);

    for (const kill_point of KILL_POINTS) {
        it(`a start killed ${kill_point.title} comes up at the next start`, async function () {
            if (await is_galera_node()) {
                this.skip();
            }
            await using database = await make_empty_database();
            const files = await fs.readdir(path.join(ROOT, 'db/migrations')).then(v => v.filter(vv => vv.endsWith('.js')));

            const killed = await run_authwall(['-e', START_KILLED_AT], database.url, {KILL_AT: kill_point.kill_at});
            assert.strictEqual(killed.code, 'SIGKILL', killed.output.slice(-600));

            // MySQL committed the lock with the first schema statement; the
            // others roll it back with the migration.
            const is_mysql = (config.knexvars.custom.name === 'mysql');
            assert.deepStrictEqual(await lock_rows_read(database.url), [is_mysql ? 1 : 0]);

            const run = await run_authwall(['src/index.js'], database.url);
            assert.ok(run.healthy, run.output.slice(-600));
            if (is_mysql) {
                assert.ok(run.output.includes(`[migrations_lock_released] ⚠️ knex_migrations_lock was left set by a run stopped in the middle of the migrations: ${kill_point.taken_back} taken back, released`), run.output.slice(-600));
            }
            else {
                assert.ok(!run.output.includes('[migrations_lock_released]'), run.output.slice(-600));
            }
            assert.strictEqual(await migrations_count(database.url), files.length);
        });
    }

    // The lock stays set until the take-back is done: a start stopped in
    // the middle of it leaves the next one to take back what is left. Only
    // MySQL leaves a migration half made.
    for (const kill_point of SECOND_KILL_POINTS) {
        it(`a start killed again ${kill_point.title} comes up at the start after it`, async function () {
            if (!await is_plain_mysql()) {
                this.skip();
            }
            await using database = await make_empty_database();
            const files = await fs.readdir(path.join(ROOT, 'db/migrations')).then(v => v.filter(vv => vv.endsWith('.js')));
            const killed = await run_authwall(['-e', START_KILLED_AT], database.url, {KILL_AT: 'users_slug_unique'});
            assert.strictEqual(killed.code, 'SIGKILL', killed.output.slice(-600));

            const killed_again = await run_authwall(['-e', START_KILLED_AT], database.url, {KILL_AT: kill_point.kill_at});
            assert.strictEqual(killed_again.code, 'SIGKILL', killed_again.output.slice(-600));
            assert.deepStrictEqual(await lock_rows_read(database.url), [1]);

            const run = await run_authwall(['src/index.js'], database.url);
            assert.ok(run.healthy, run.output.slice(-600));
            assert.ok(run.output.includes(`[migrations_lock_released] ⚠️ knex_migrations_lock was left set by a run stopped in the middle of the migrations: ${kill_point.line}`), run.output.slice(-600));
            assert.strictEqual(await migrations_count(database.url), files.length);
        });
    }

    // A start that fails while it takes back the migration a killed start
    // left half made, here on a table of another app that points at it,
    // stops with knex's lock still set: the next start takes the migration
    // back. Only MySQL leaves a migration half made.
    it('a start that fails taking a half-made migration back leaves it for the next start', async function () {
        if (!await is_plain_mysql()) {
            this.skip();
        }
        await using database = await make_empty_database();
        const files = await fs.readdir(path.join(ROOT, 'db/migrations')).then(v => v.filter(vv => vv.endsWith('.js')));
        const killed = await run_authwall(['-e', START_KILLED_AT], database.url, {KILL_AT: 'users_slug_unique'});
        assert.strictEqual(killed.code, 'SIGKILL', killed.output.slice(-600));

        await table_pointing_at_users_make(database.url);
        const failed = await run_authwall(['src/index.js'], database.url);
        assert.ok(!failed.healthy && (failed.code !== 0), failed.output.slice(-600));
        // MySQL 5.7 and 8 word the refusal apart: the statement is the same.
        assert.ok(failed.output.includes('drop table `users` - '), failed.output.slice(-600));
        assert.deepStrictEqual(await lock_rows_read(database.url), [1]);

        await table_pointing_at_users_drop(database.url);
        const run = await run_authwall(['src/index.js'], database.url);
        assert.ok(run.healthy, run.output.slice(-600));
        assert.strictEqual(await migrations_count(database.url), files.length);
    });

    // The administrator gave Authwall's user no ALTER: the start makes
    // a table and may not add its keys. A supervisor starts it again,
    // and it stops on the missing right, not on the table the first one
    // made. Only MySQL leaves a migration half made.
    it('a start refused a right in the middle of a migration comes up once it is granted', async function () {
        if (!await is_plain_mysql()) {
            this.skip();
        }
        await using database = await make_empty_database();
        await using user = await make_user_without_alter(database.url);
        const files = await fs.readdir(path.join(ROOT, 'db/migrations')).then(v => v.filter(vv => vv.endsWith('.js')));
        for (const nth of ['first', 'second']) {
            const refused = await run_authwall(['src/index.js'], user.url);
            assert.ok(!refused.healthy && (refused.code !== 0), `${nth}: ${refused.output.slice(-600)}`);
            assert.ok(refused.output.includes('ALTER command denied to user'), `${nth}: ${refused.output.slice(-600)}`);
        }

        await user.grant_all();
        const run = await run_authwall(['src/index.js'], user.url);
        assert.ok(run.healthy, run.output.slice(-600));
        assert.ok(run.output.includes('20260313193224_users.js taken back, released'), run.output.slice(-600));
        assert.strictEqual(await migrations_count(database.url), files.length);
    });

    // An upgrade: the table the migration changes holds an account, and
    // a trigger of the administrator refuses the UPDATE between its new
    // columns.
    it('an upgrade refused in the middle of a migration comes up once what refused it is gone, the account kept', async function () {
        if (!await is_plain_mysql()) {
            this.skip();
        }
        await using database = await make_empty_database();
        const files = await fs.readdir(path.join(ROOT, 'db/migrations')).then(v => v.filter(vv => vv.endsWith('.js')));
        await earlier_version_database_make(database.url, '20260929120000_user_identities__primary_at.js');
        await account_with_two_addresses_make(database.url);
        await sql_run(database.url, 'CREATE TRIGGER no_change BEFORE UPDATE ON user_identities FOR EACH ROW SIGNAL SQLSTATE \'45000\' SET MESSAGE_TEXT = \'No change before 22:00\'');
        const refused = await run_authwall(['src/index.js'], database.url);
        assert.ok(!refused.healthy && (refused.code !== 0), refused.output.slice(-600));
        assert.ok(refused.output.includes('No change before 22:00'), refused.output.slice(-600));

        await sql_run(database.url, 'DROP TRIGGER no_change');
        const run = await run_authwall(['src/index.js'], database.url);
        assert.ok(run.healthy, run.output.slice(-600));
        assert.strictEqual(await migrations_count(database.url), files.length);
        assert.deepStrictEqual(await addresses_read(database.url), [
            {value: 'ann@acme.test', is_primary: true},
            {value: 'ann@gmail.test', is_primary: false},
        ]);
    });

    // The newest migration, whichever it is, can run again after a start
    // stopped at any statement of its own, as db/migrations/README.md asks
    // of every migration: one written without it fails here on MySQL. There
    // the start after it takes the migration back with its down, and that
    // start is stopped too at each statement of the down: the one after it
    // must come up as well. One that only changes rows is rolled back whole
    // on MySQL too, exports no is_made_in_part, and its down is not run. Its
    // statements alone, to stay fast.
    it('a start killed at any statement of the newest migration comes up at the next start', async function () {
        this.timeout(300000);
        if (await is_galera_node()) {
            this.skip();
        }
        const files = await fs.readdir(path.join(ROOT, 'db/migrations')).then(v => v.filter(vv => vv.endsWith('.js')).sort());
        const newest = files.at(-1);
        const count = await newest_statements_count(newest);
        assert.ok(count > 0, `${newest} sent no statement`);
        const down_count = await newest_down_statements_count(newest, count);
        const {is_made_in_part} = require(path.join(ROOT, 'db/migrations', newest));
        const is_taken_back = (config.knexvars.custom.name === 'mysql') && (is_made_in_part !== undefined);
        assert.strictEqual(down_count !== null, is_taken_back, `${newest}: its down ran ${down_count} statements`);
        const down_kill_points = (down_count === null) ? 0 : (down_count + 1);
        for (let kill_at = 1; kill_at <= count + 1; ++kill_at) {
            for (let kill_down_at = 0; kill_down_at <= down_kill_points; ++kill_down_at) {
                const where = `${newest}, killed at ${kill_at} of ${count}, then in its down at ${kill_down_at} of ${down_count}`;
                await using database = await make_empty_database();
                const killed = await run_authwall(['-e', START_KILLED_IN_NEWEST], database.url, {NEWEST_MIGRATION: newest, KILL_AT_N: String(kill_at)});
                assert.strictEqual(killed.code, 'SIGKILL', `${where}: ${killed.output.slice(-600)}`);
                if (kill_down_at > 0) {
                    // Killed only where its down runs: surely after a
                    // start killed once the whole of up was made.
                    const killed_in_down = await run_authwall(['-e', START_KILLED_IN_NEWEST], database.url, {NEWEST_MIGRATION: newest, KILL_DOWN_AT_N: String(kill_down_at)});
                    assert.ok((kill_at <= count) || (killed_in_down.code === 'SIGKILL'), `${where}: ${killed_in_down.output.slice(-600)}`);
                }
                const run = await run_authwall(['src/index.js'], database.url);
                assert.ok(run.healthy, `${where}: ${run.output.slice(-600)}`);
                assert.strictEqual(await migrations_count(database.url), files.length);
            }
        }
    });

    // Nothing was released, so no migration takes anything back: a
    // table of the same name as one of ours stops the start, as it
    // always did, and the start after it: what was there before a start
    // is not its own.
    it('a table of another app, empty, is left alone and stops every start', async function () {
        await using database = await make_empty_database();
        await table_of_another_app_make(database.url);

        for (const nth of ['first', 'second']) {
            const run = await run_authwall(['src/index.js'], database.url);
            assert.ok(!run.healthy && (run.code !== 0), `${nth}: ${run.output.slice(-600)}`);
            assert.ok(run.output.includes(TABLE_EXISTS_WORDS[config.knexvars.custom.name]), `${nth}: ${run.output.slice(-600)}`);
            assert.deepStrictEqual(await users_columns_read(database.url), ['id', 'name']);
        }
    });

    // Percona XtraDB Cluster refuses GET_LOCK in its default strict mode,
    // and on any Galera node a lock by name is that node's alone: there the
    // start and both scripts run the migrations as they are. The start
    // applies each migration in a batch of its own, so the rollback takes
    // back the newest one alone.
    it('on a Galera node, a start comes up, and bin/migrate-rollback --yes and bin/migrate run', async function () {
        if (!await is_galera_node()) {
            this.skip();
        }
        await using database = await make_empty_database();
        const files = await fs.readdir(path.join(ROOT, 'db/migrations')).then(v => v.filter(vv => vv.endsWith('.js')));

        const run = await run_authwall(['src/index.js'], database.url);
        assert.ok(run.healthy, run.output.slice(-600));
        assert.strictEqual(await migrations_count(database.url), files.length);

        const rollback = await run_authwall(['bin/migrate-rollback', '--yes'], database.url);
        assert.strictEqual(rollback.code, 0, rollback.output.slice(-600));
        assert.strictEqual(await migrations_count(database.url), files.length - 1);

        const migrate = await run_authwall(['bin/migrate'], database.url);
        assert.strictEqual(migrate.code, 0, migrate.output.slice(-600));
        assert.strictEqual(await migrations_count(database.url), files.length);
        assert.deepStrictEqual(await lock_rows_read(database.url), [0]);
    });

});

// Whether the suite's database is a node of a Galera cluster, such as
// Percona XtraDB Cluster or MariaDB Galera Cluster.
async function is_galera_node()
{
    if (config.knexvars.custom.name !== 'mysql') {
        return false;
    }
    const db = db_from_knexvars(config.knexvars);
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    const [rows] = await db.raw('SHOW VARIABLES LIKE \'wsrep_on\'');
    return (rows[0]?.Value === 'ON');
}

// MySQL, and not a node of a Galera cluster: there a start takes the
// migrations in turn and takes back what a stopped one made.
async function is_plain_mysql()
{
    return (config.knexvars.custom.name === 'mysql') && !(await is_galera_node());
}

// How many statements of its own the migration sends on a start that
// applies every migration.
async function newest_statements_count(newest)
{
    await using database = await make_empty_database();
    const run = await run_authwall(['-e', START_KILLED_IN_NEWEST], database.url, {NEWEST_MIGRATION: newest, KILL_AT_N: '0'});
    assert.ok(run.healthy, run.output.slice(-600));
    const line = run.output.split('\n').find(v => v.startsWith('[newest_migration_statements] '));
    return Number(line.split(' ')[1]);
}

// How many statements the migration's down sends as a start takes back
// the migration whole, a start killed after its up, before knex recorded
// it, left. Only on MySQL does a start take it back: null elsewhere.
async function newest_down_statements_count(newest, count)
{
    await using database = await make_empty_database();
    const where = `${newest}, killed after its last statement, before knex recorded it`;
    const killed = await run_authwall(['-e', START_KILLED_IN_NEWEST], database.url, {NEWEST_MIGRATION: newest, KILL_AT_N: String(count + 1)});
    assert.strictEqual(killed.code, 'SIGKILL', `${where}: ${killed.output.slice(-600)}`);
    const run = await run_authwall(['-e', START_KILLED_IN_NEWEST], database.url, {NEWEST_MIGRATION: newest});
    assert.ok(run.healthy, `${where}: ${run.output.slice(-600)}`);
    const line = run.output.split('\n').find(v => v.startsWith('[newest_down_statements] '));
    return (line === undefined) ? null : Number(line.split(' ')[1]);
}

function knexvars_from_url(url)
{
    if (url.startsWith('sqlite://')) {
        return {...config.knexvars, connection: {filename: url.slice('sqlite://'.length)}};
    }
    return {...config.knexvars, connection: url};
}

async function table_of_another_app_make(url)
{
    const db = db_from_knexvars(knexvars_from_url(url));
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    await db.schema.createTable('users', function (table) {
        table.integer('id').primary();
        table.string('name', 50);
    });
}

async function table_pointing_at_users_make(url)
{
    const db = db_from_knexvars(knexvars_from_url(url));
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    await db.schema.createTable('pointing_at_users', function (table) {
        table.integer('user_id').unsigned().references('id').inTable('users');
    });
}

async function table_pointing_at_users_drop(url)
{
    const db = db_from_knexvars(knexvars_from_url(url));
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    await db.schema.dropTable('pointing_at_users');
}

// The database as an earlier version left it: every migration before
// file.
async function earlier_version_database_make(url, file)
{
    const db = db_from_knexvars(knexvars_from_url(url));
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    while (await db.migrate.list().then(v => v[1][0].file) !== file) {
        await db.migrate.up();
    }
}

async function account_with_two_addresses_make(url)
{
    const db = db_from_knexvars(knexvars_from_url(url));
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    const now = new Date();
    const dates = {created_at: now, updated_at: now};
    const [user_id] = await db('users').insert({uid: 'awuser_ann', slug: 'ann', ...dates});
    await db('user_identities').insert([
        {uid: 'awident_ann1', user_id, type: 'email', value: 'ann@acme.test', value_normalized: 'ann@acme.test', verified_at: now, ...dates},
        {uid: 'awident_ann2', user_id, type: 'email', value: 'ann@gmail.test', value_normalized: 'ann@gmail.test', verified_at: now, ...dates},
    ]);
}

async function addresses_read(url)
{
    const db = db_from_knexvars(knexvars_from_url(url));
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    const rows = await db('user_identities').where({type: 'email'}).orderBy('id');
    return rows.map(v => ({value: v.value, is_primary: v.primary_at !== null}));
}

async function sql_run(url, sql)
{
    const db = db_from_knexvars(knexvars_from_url(url));
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    await db.raw(sql);
}

async function users_columns_read(url)
{
    const db = db_from_knexvars(knexvars_from_url(url));
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    const info = await db('users').columnInfo();
    return Object.keys(info).sort();
}

async function lock_rows_read(url)
{
    const db = db_from_knexvars(knexvars_from_url(url));
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    return await db('knex_migrations_lock').pluck('is_locked');
}

async function migrations_count(url)
{
    const db = db_from_knexvars(knexvars_from_url(url));
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    const names = await db('knex_migrations').pluck('name');
    return names.length;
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

// A user of this MySQL database with every right a start uses but
// ALTER, until grant_all, dropped when disposed.
async function make_user_without_alter(database_url)
{
    const db = db_from_knexvars(config.knexvars);
    const url = new URL(database_url);
    const database = url.pathname.slice(1);
    url.username = 'authwall_no_alter';
    url.password = 'no-alter-S3CRET-pw';
    await db.raw('DROP USER IF EXISTS ??@\'%\'', [url.username]);
    await db.raw('CREATE USER ??@\'%\' IDENTIFIED BY ?', [url.username, url.password]);
    await db.raw('GRANT CREATE, DROP, SELECT, INSERT, UPDATE, DELETE ON ??.* TO ??@\'%\'', [database, url.username]);
    return {
        url: url.href,
        grant_all: () => db.raw('GRANT ALL ON ??.* TO ??@\'%\'', [database, url.username]),
        [Symbol.asyncDispose]: async function () {
            await db.raw('DROP USER IF EXISTS ??@\'%\'', [url.username]);
            await db.destroy();
        },
    };
}

async function make_temp_dir()
{
    const dir_path = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-stopped-'));
    return {
        path: dir_path,
        [Symbol.asyncDispose]: async function () {
            await fs.rm(dir_path, {recursive: true, force: true});
        },
    };
}

// Authwall started with none of this run's AUTHWALL_ settings, only the
// database's and those of the case, and sent SIGTERM once it says it
// listens; or a script of bin/, run to its end.
async function run_authwall(args, authwall_db, env_of_case = {})
{
    const port = await hold_port();
    const env = {...env_of_case, AUTHWALL_DB: authwall_db, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port)};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    return new Promise(function (resolve) {
        let healthy = false;

        const chunks = [];
        const child = child_process.spawn(process.execPath, args, {cwd: ROOT, env: {...clean_env, ...env}});
        child.stdout.on('data', v => chunks.push(v));
        child.stderr.on('data', v => chunks.push(v));
        child.on('close', function (code, signal) {
            resolve({code: code ?? signal, healthy, output: Buffer.concat(chunks).toString()});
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

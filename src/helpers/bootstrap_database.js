const Promise = require('bluebird');
const als = require('./als');
const assert_database_not_for_tests = require('./assert/assert_database_not_for_tests');
const assert_database_utf8 = require('./assert/assert_database_utf8');
const assert_database_writable = require('./assert/assert_database_writable');
const db = require('../../db');
const is_migrations_race = require('./is_migrations_race');
const migrations_run_in_turn = require('./migrations_run_in_turn');

async function bootstrap_database()
{
    als.logger.write(`📡 Connecting to ${db.client.config.custom.label}...`);

    const max_attempts = 30;
    const delay_ms = 1000;

    for (let attempt = 1; attempt <= max_attempts; ++attempt) {
        // A connection of its own: the pool waits for one, and a wrong
        // password or a host not up yet would wait its whole minute, then
        // say only that the pool is full.
        try {
            await db.client.destroyRawConnection(await db.client.acquireRawConnection());
            break;
        }
        catch (error) {
            if (attempt === max_attempts) {
                als.logger.write(`❌ ${db.client.config.custom.label} initialization failed`);
                throw error;
            }
            als.logger.write(`⏳ ${db.client.config.custom.label} not ready (attempt ${attempt}/${max_attempts}) - ${JSON.stringify(error.message).slice(1, -1)}`);
            await Promise.delay(delay_ms);
        }
    }

    als.logger.write(`✅ Connection to ${db.client.config.custom.label} established`);

    let version;
    switch (db.client.config.custom.name) {
    case 'sqlite':
        version = await db.raw('SELECT sqlite_version() AS version').then(v => v[0].version);
        break;
    case 'mysql':
        version = await db.raw('SELECT VERSION() AS version').then(v => v[0][0].version);
        break;
    case 'postgres':
        version = await db.raw('SELECT VERSION() AS version').then(v => v.rows[0].version);
        break;
    default:
        throw new Error(`Invalid database driver: ${db.client.config.custom.name}`);
    }
    als.logger.write(`🧬 ${db.client.config.custom.label} version: ${version}`);

    await assert_database_not_for_tests();
    await assert_database_utf8();
    await assert_database_writable();

    await migrations_apply();

    als.logger.write(`✅ ${db.client.config.custom.label} is ready`);
}

// Two copies started together on one database (docs/recipes.md, "Two
// copies, one database"): each migration takes knex's lock, so the second
// finds it held, or both make knex's own tables at the same moment; on
// MySQL the second finds the lock by name of migrations_run_in_turn held.
// That copy waits and tries again. A lock held past the wait is one a copy
// still applying migrations holds, or, on a node of a Galera cluster, one a
// start stopped in the middle of them left: the start stops, naming it.
async function migrations_apply()
{
    const max_attempts = 60;
    const delay_ms = 1000;

    for (let attempt = 1; attempt <= max_attempts; ++attempt) {
        try {
            await migrations_run_in_turn(db, v => als.logger.write(`[migrations_lock_released] ⚠️ ${v}`), migrations_pending_apply);
            return;
        }
        catch (error) {
            if (!is_migrations_race(error)) {
                throw error;
            }
            if (attempt === max_attempts) {
                throw new Error(format_migrations_lock_held(max_attempts*delay_ms/1000, error), {cause: error});
            }
            if ((error.name === 'MigrationLocked') && await migrations_lock_rows_cut_to_one()) {
                continue;
            }
            als.logger.write(`⏳ Another copy is applying migrations (attempt ${attempt}/${max_attempts}) - ${JSON.stringify(error.message).slice(1, -1)}`);
            await Promise.delay(delay_ms);
        }
    }
}

// knex makes the one row of its lock table when it finds the table empty,
// and two copies that find it so at once make two (CI #75). knex then never
// takes the lock, which must change exactly one row: every start waited out
// its minute and stopped on a lock nobody held, and the UPDATE its message
// names did not help. The rows after the first go, and knex takes the lock
// again; a lock a copy holds is a table of one row, and stays. True when
// rows went.
async function migrations_lock_rows_cut_to_one()
{
    const table = `${db.client.config.migrations.tableName}_lock`;
    const row = await db(table).min({first: 'index'}).first();
    const count = await db(table).where('index', '>', row.first).del();
    if (count > 0) {
        als.logger.write(`🔧 ${table} had ${count + 1} rows, made by two copies at once: kept the first`);
    }
    return count > 0;
}

// Each pending migration, in a batch of its own, within the turn of the
// migrations.
async function migrations_pending_apply()
{
    for (const migration of await db.migrate.list().then(v => v[1])) {
        als.logger.write(`⚙️  Applying migration ${migration.file}...`);
        await db.migrate.up();
    }
}

// The lock by name is held by a live connection: a copy applying
// migrations, or one of a copy whose host went down, which MySQL keeps
// until it finds it gone. knex's lock still set is a copy's at work, or,
// on a node of a Galera cluster, where nothing takes it back
// (migrations_run_in_turn.js), one a start stopped in the middle of the
// migrations left. The image has no bin/migrate: the statements run in any
// client of the database.
function format_migrations_lock_held(seconds, error)
{
    if (error.name === 'MigrationsLockByNameHeld') {
        return `The migrations lock is still held after ${seconds} s: another copy is applying migrations, so start this one again once that one is up; with no other copy running, MySQL still keeps the connection of one that went down: SELECT IS_USED_LOCK('${error.lock_name}') gives its id, and KILL with that id ends it`;
    }
    return `The migrations lock is still held after ${seconds} s: another copy is applying migrations, or one stopped in the middle of them; once no other copy is starting, release it with UPDATE knex_migrations_lock SET is_locked = 0`;
}

module.exports = bootstrap_database;

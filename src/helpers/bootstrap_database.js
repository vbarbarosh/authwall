const Promise = require('bluebird');
const als = require('./als');
const assert_database_writable = require('./assert/assert_database_writable');
const db = require('../../db');

async function bootstrap_database()
{
    als.logger.write(`📡 Connecting to ${db.client.config.custom.label}...`);

    const max_attempts = 30;
    const delay_ms = 1000;

    for (let attempt = 1; attempt <= max_attempts; ++attempt) {
        try {
            await db.raw('SELECT 1');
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

    await migrations_apply();

    await assert_database_writable();

    als.logger.write(`✅ ${db.client.config.custom.label} is ready`);
}

// Two copies started together on one database (docs/recipes.md, "Two
// copies, one database"): each migration takes knex's lock, so the second
// finds it held, or both make knex's own tables at the same moment. That
// copy waits and tries again. A lock held past the wait is one a start
// stopped mid-migration left (AW-130): the start stops, naming it.
async function migrations_apply()
{
    const max_attempts = 60;
    const delay_ms = 1000;

    for (let attempt = 1; attempt <= max_attempts; ++attempt) {
        try {
            for (const migration of await db.migrate.list().then(v => v[1])) {
                als.logger.write(`⚙️  Applying migration ${migration.file}...`);
                await db.migrate.up();
            }
            return;
        }
        catch (error) {
            if (!is_migrations_race(error)) {
                throw error;
            }
            if (attempt === max_attempts) {
                throw new Error(format_migrations_lock_held(max_attempts*delay_ms/1000), {cause: error});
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

// knex's own lock, held; or knex's own table made by another copy between
// this one's look and its create: SQLite and MySQL say it already exists,
// PostgreSQL may say so of the row type it makes with the table. A table of
// a migration that exists is no race: it stops the start as it is.
function is_migrations_race(error)
{
    if (error.name === 'MigrationLocked') {
        return true;
    }
    return /create table [`"]knex_migrations(_lock)?[`"]/.test(error.message)
        && /already exists|pg_type_typname_nsp_index/.test(error.message);
}

// The image has no bin/migrate: the statement runs in any client of the
// database.
function format_migrations_lock_held(seconds)
{
    return `The migrations lock is still held after ${seconds} s: another copy is applying migrations, or one stopped in the middle of them; once no other copy is starting, release it with UPDATE knex_migrations_lock SET is_locked = 0`;
}

module.exports = bootstrap_database;

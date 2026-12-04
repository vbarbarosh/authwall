const config = require('../../../config');
const db = require('../../../db');

// Thrown to take the write back: a transaction rolls back on a throw.
const TAKEN_BACK = new Error('The write of the check is taken back');

// What each database answers to a write it refuses: SQLite a read-only file
// or folder, MySQL a missing grant or a read-only server, PostgreSQL a
// missing grant or a read-only database. Any other failure, a busy file or a
// lost connection, says nothing of grants and goes on as it is.
const REFUSED_WRITE_CODES = [
    'SQLITE_CANTOPEN',
    'SQLITE_PERM',
    'SQLITE_READONLY',
    'SQLITE_READONLY_DIRECTORY',
    'ER_TABLEACCESS_DENIED_ERROR',
    'ER_DBACCESS_DENIED_ERROR',
    'ER_OPTION_PREVENTS_STATEMENT',
    'ER_CANT_EXECUTE_IN_READ_ONLY_TRANSACTION',
    '42501',
    '25006',
];

// A database Authwall can read but not write starts, answers its health
// check, and then fails every sign-in on its session. A write made and taken
// back finds it at start, before the migrations, which stops, naming what
// to fix and never a password. It writes the migrations' lock row: every
// database has it once the migrations ran, and knex, not the app, decides
// its columns. A new database has no table yet, and the migrations write it
// first. The value changes, since SQLite skips a row written unchanged, and
// then never needs the journal a read-only folder refuses.
async function assert_database_writable()
{
    if (!await db.schema.hasTable('knex_migrations_lock')) {
        return;
    }
    try {
        await db.transaction(async function () {
            await db('knex_migrations_lock').increment('is_locked', 1);
            throw TAKEN_BACK;
        });
    }
    catch (error) {
        if (error === TAKEN_BACK) {
            return;
        }
        if (REFUSED_WRITE_CODES.includes(error.code)) {
            throw new Error(format_database_not_writable(config.knexvars), {cause: error});
        }
        throw error;
    }
}

// The names as AUTHWALL_DB gives them: knex keeps PostgreSQL's parsed, its
// password beside them.
function format_database_not_writable(knexvars)
{
    if (knexvars.custom.name === 'sqlite') {
        return `AUTHWALL_DB: the SQLite file ${knexvars.connection.filename} cannot be written (check its owner and mode, and its folder's)`;
    }
    const url = new URL(knexvars.connection.uri ?? knexvars.connection);
    const user = decodeURIComponent(url.username);
    const database = decodeURIComponent(url.pathname.slice(1));
    return `AUTHWALL_DB: user ${user} cannot write to database ${database} (check its grants, and that the database is not read-only)`;
}

module.exports = assert_database_writable;

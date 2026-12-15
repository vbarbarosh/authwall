const fs = require('fs');
const knex = require('knex');

// What a folder answers when no file can be made in it: it is another
// user's, it is not there, or it is read-only.
const FOLDER_REFUSAL_CODES = ['EACCES', 'ENOENT', 'EPERM', 'EROFS'];

// A knex instance for these settings. A SQLite file that does not exist yet
// is made here first, readable by its owner only: SQLite would make it with
// the process umask, 0644 under the usual 022, and every user of the machine
// could read the password hashes and addresses in it (AW-169). An existing
// file keeps its mode.
//
// Each MySQL and PostgreSQL connection sets what Authwall reads and writes
// by, whatever its administrator set for the server, the database or the
// role; the others keep theirs. A SQLite connection is handed out outside
// any transaction. Here, not in knexfile.js: a function there cannot be
// copied with the config (structuredClone).
function db_from_knexvars(knexvars)
{
    if (knexvars.connection?.filename) {
        sqlite_file_create(knexvars.connection.filename);
    }
    switch (knexvars.client) {
    case 'mysql2':
        return knex({...knexvars, pool: {...knexvars.pool, afterCreate: mysql_text_as_sent}});
    case 'pg':
        return knex({...knexvars, pool: {...knexvars.pool, afterCreate: postgres_dates_and_strings_standard}});
    default:
        return knex({...knexvars, pool: {...knexvars.pool, validate: is_connection_outside_transaction}});
    }
}

// A file that cannot be made stops the start on a line that names the
// setting, as a file that cannot be written does
// (assert/assert_database_writable.js). In the Docker image Authwall's user
// writes the data folder alone, so a path beside it is such a file.
function sqlite_file_create(filename)
{
    try {
        fs.closeSync(fs.openSync(filename, 'wx', 0o600));
    }
    catch (error) {
        if (error.code === 'EEXIST') {
            return;
        }
        if (FOLDER_REFUSAL_CODES.includes(error.code)) {
            throw new Error(`AUTHWALL_DB: the SQLite file ${filename} cannot be made (check that its folder is there, and the folder's owner and mode)`, {cause: error});
        }
        throw error;
    }
}

// mysql2 escapes a quote in text with a backslash. With NO_BACKSLASH_ESCAPES
// in sql_mode the server keeps the backslash: a session saved as
// {\"csrf_token\":…} could not be read back, and nobody stayed signed in.
// The rest of the mode stays as it is.
function mysql_text_as_sent(conn, done)
{
    conn.query("SET SESSION sql_mode = TRIM(BOTH ',' FROM REPLACE(CONCAT(',', @@SESSION.sql_mode, ','), ',NO_BACKSLASH_ESCAPES,', ','))", function (error) {
        done(error, conn);
    });
}

// node-postgres reads a date from ISO text only. With a DateStyle of SQL,
// German or Postgres every date read was null: a session's deadline counted
// from 1970, and nobody stayed signed in. The order of day and month a
// DateStyle names stays; ISO text has one order. With
// standard_conforming_strings off, a backslash in a string of the
// migrations' SQL escaped its closing quote, and the start stopped.
function postgres_dates_and_strings_standard(conn, done)
{
    conn.query('SET DateStyle TO ISO; SET standard_conforming_strings TO on', function (error) {
        done(error, conn);
    });
}

// SQLite keeps a transaction open when it refuses its COMMIT: a deferred
// foreign key it fails, another program reading the file past the busy
// timeout. knex 3.3 rejects the transaction and sends no ROLLBACK, and its
// one connection went back to the pool inside it (AW-210): every later
// BEGIN failed, what was written meanwhile was never committed, and the
// file stayed locked for other programs, until a restart. The pool checks
// a connection before it hands it out: one still inside a transaction is
// closed, which rolls the transaction back, and another is opened.
function is_connection_outside_transaction(conn)
{
    return !conn.inTransaction;
}

module.exports = db_from_knexvars;

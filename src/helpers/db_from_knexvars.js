const fs = require('fs');
const knex = require('knex');

// What a folder answers when no file can be made in it: it is another
// user's, it is not there, or it is read-only.
const FOLDER_REFUSAL_CODES = ['EACCES', 'ENOENT', 'EPERM', 'EROFS'];
// The value in "Duplicate entry 'email-ann@corp.test' for key 'users.uid'",
// whatever language the server says it in: the key's name is the last thing
// quoted, and all that is quoted before it is the value.
const MYSQL_DUPLICATE_VALUE = /'.*'(?=[^']*'[^']*'[^']*$)/s;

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
    const db = knex({...knexvars, pool: {...knexvars.pool, ...pool_callbacks(knexvars.client)}});
    if (knexvars.client === 'better-sqlite3') {
        sqlite_transactions_wait_for_lock(db.client);
    }
    db.on('query-error', query_error_values_remove);
    return db;
}

function pool_callbacks(client)
{
    switch (client) {
    case 'mysql2':
        return {afterCreate: mysql_text_as_sent};
    case 'pg':
        return {afterCreate: postgres_dates_and_strings_standard};
    default:
        return {validate: is_connection_outside_transaction};
    }
}

// The query stands in a failing query's error with its placeholders
// (compileSqlOnError in knexfile.js), and its values stood there all the
// same: MySQL quotes the one a unique index refused, an address or a
// provider's id, mysql2 keeps the whole query with every value in it, a
// password's hash too, and PostgreSQL names the row in its details. The log
// and Sentry got the first, and the output of a start it stopped got all.
function query_error_values_remove(error)
{
    if (error.code === 'ER_DUP_ENTRY') {
        const message = error.sqlMessage.replace(MYSQL_DUPLICATE_VALUE, '[Filtered]');
        error.message = error.message.replace(error.sqlMessage, () => message);
        error.stack = error.stack.replace(error.sqlMessage, () => message);
    }
    delete error.sqlMessage;
    delete error.sql;
    delete error.detail;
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

// SQLite lets one program write at a time, and has another wait for its turn
// only where its transaction has read nothing yet. One that read first, as
// the removal of an address does, had its first write refused at once while
// an operator's command wrote: "database is locked", and the person read an
// error. So each asks for its turn as it begins, and waits there up to 5
// seconds, as a write outside a transaction does. knex has no option for it.
function sqlite_transactions_wait_for_lock(client)
{
    const transaction = client.transaction;
    client.transaction = function (...args) {
        const out = transaction.apply(this, args);
        out.begin = function (conn) {
            return this.query(conn, 'BEGIN IMMEDIATE;');
        };
        return out;
    };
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

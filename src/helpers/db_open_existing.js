const UserFriendlyError = require('@vbarbarosh/node-helpers/src/errors/UserFriendlyError');
const assert_sqlite_file_there = require('./assert/assert_sqlite_file_there');
const db_from_knexvars = require('./db_from_knexvars');
const format_database = require('./format/format_database');

// The database of an Authwall that has run, for a script of bin/ that works
// on the accounts in it. A SQLite file that is not there, or a database no
// start has set up, where the operator would read "no such table", is
// refused, and left as it is.
async function db_open_existing(knexvars)
{
    assert_sqlite_file_there(knexvars);
    const db = db_from_knexvars(knexvars);
    try {
        if (!await db.schema.hasTable('users')) {
            throw new UserFriendlyError(`AUTHWALL_DB: ${format_database(knexvars)} holds no accounts: Authwall has never started on it`);
        }
        return db;
    }
    catch (error) {
        await db.destroy();
        throw error;
    }
}

module.exports = db_open_existing;

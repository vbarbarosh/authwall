const UserFriendlyError = require('@vbarbarosh/node-helpers/src/errors/UserFriendlyError');
const db_from_knexvars = require('./db_from_knexvars');
const format_database = require('./format/format_database');
const fs = require('fs');

// The database of an Authwall that has run, for a script of bin/ that works
// on the accounts in it. db_from_knexvars makes a SQLite file that is not
// there: a mistyped path, or a container run without its data folder, would
// leave an empty one behind, and the operator reads "no such table". A file
// that is not there, or a database no start has set up, is refused instead,
// and left as it is.
async function db_open_existing(knexvars)
{
    const filename = knexvars.connection?.filename;
    if (filename && !fs.existsSync(filename)) {
        throw new UserFriendlyError(`AUTHWALL_DB: the SQLite file ${filename} is not there: check its path, and that the data folder is mounted`);
    }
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

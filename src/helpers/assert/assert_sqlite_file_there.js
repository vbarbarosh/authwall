const UserFriendlyError = require('@vbarbarosh/node-helpers/src/errors/UserFriendlyError');
const fs = require('fs');

// Throws where the database is a SQLite file that is not there, before it is
// opened: db_from_knexvars makes the file. A mistyped path, or a container
// run without its data folder, would leave an empty one behind, and a
// command that works on what an Authwall has kept would find nothing in it.
function assert_sqlite_file_there(knexvars)
{
    const filename = knexvars.connection?.filename;
    if (filename && !fs.existsSync(filename)) {
        throw new UserFriendlyError(`AUTHWALL_DB: the SQLite file ${filename} is not there: check its path, and that the data folder is mounted`);
    }
}

module.exports = assert_sqlite_file_there;

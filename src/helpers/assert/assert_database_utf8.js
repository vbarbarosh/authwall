const config = require('../../../config');
const db = require('../../../db');

// A PostgreSQL database keeps its text in the encoding it was made with.
// One in LATIN1 refuses a name in Cyrillic or with an emoji, one in
// SQL_ASCII counts a column's length in bytes and refuses a long one; the
// start went on, and the save answered "An error occurred" later. The start
// stops, naming the encoding and the way out, before the migrations make a
// table in it. MySQL's tables are made utf8mb4 (knexfile.js), SQLite's text
// is UTF-8.
async function assert_database_utf8()
{
    if (config.knexvars.custom.name !== 'postgres') {
        return;
    }
    const encoding = await db.raw('SHOW server_encoding').then(v => v.rows[0].server_encoding);
    if (encoding !== 'UTF8') {
        throw new Error(format_database_not_utf8(config.knexvars, encoding));
    }
}

// The database as AUTHWALL_DB names it, never its password.
function format_database_not_utf8(knexvars, encoding)
{
    const url = new URL(knexvars.connection.uri ?? knexvars.connection);
    const database = decodeURIComponent(url.pathname.slice(1));
    return `AUTHWALL_DB: database ${database} is in ${encoding}, and Authwall needs UTF8: make one with CREATE DATABASE … ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0, and move the data over as docs/deployment.md says`;
}

module.exports = assert_database_utf8;

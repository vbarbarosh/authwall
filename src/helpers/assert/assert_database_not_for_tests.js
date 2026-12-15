const config = require('../../../config');
const const_test_database = require('../const/const_test_database');
const db = require('../../../db');
const format_database = require('../format/format_database');

// The test suites mark a database they make, sign up their accounts in it,
// an e2e run's with known passwords, and empty it at their next run. An app
// started there served those accounts, and its own users were gone after
// that run (AW-129). The suites' harnesses start it there, saying so
// in-process (config.test_database_allowed); every other start stops,
// naming the database, before the migrations and the seed touch it.
async function assert_database_not_for_tests()
{
    if (config.test_database_allowed) {
        return;
    }
    if (await db.schema.hasTable(const_test_database.mark_table)) {
        throw new Error(`AUTHWALL_DB: ${format_database(config.knexvars)} holds the table "${const_test_database.mark_table}", so it is the test suites' own: their next run empties it, and an e2e run leaves accounts with known passwords in it. Name an empty database in AUTHWALL_DB`);
    }
}

module.exports = assert_database_not_for_tests;

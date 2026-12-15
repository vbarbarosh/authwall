const cli = require('@vbarbarosh/node-helpers/src/cli');
const config = require('../config');

cli(main);

// The app started on the test suites' own database, which it refuses to
// every other start (bootstrap_database): for a test that starts it there,
// in a process of its own.
async function main()
{
    config.test_database_allowed = true;
    require('../src/index');
}

const cli = require('@vbarbarosh/node-helpers/src/cli');
const config = require('../config');
const knexvars_disk_not_awaited = require('./knexvars_disk_not_awaited');

cli(main);

// The app started on the test suites' own database, which it refuses to
// every other start (bootstrap_database): for a test that starts it there,
// in a process of its own.
async function main()
{
    config.test_database_allowed = true;
    config.knexvars = knexvars_disk_not_awaited(config.knexvars);
    require('../src/index');
}

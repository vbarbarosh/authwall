const cli = require('@vbarbarosh/node-helpers/src/cli');
const config = require('../../config');
const db_from_knexvars = require('../../src/helpers/db_from_knexvars');
const fs = require('fs');
const knexvars_disk_not_awaited = require('../knexvars_disk_not_awaited');
const os = require('os');
const path = require('path');
const spin_test_database = require('../spin_test_database');
const {create_echo_server} = require('../setup_servers');
const {once} = require('events');

cli(main);

async function main()
{
    config.knexvars = knexvars_disk_not_awaited(config.knexvars);

    // Before the app migrates and seeds it (AW-105).
    const db = db_from_knexvars(config.knexvars);
    try {
        await spin_test_database(db);
    }
    finally {
        await db.destroy();
    }
    // The suites' own database, marked just now: the app refuses it to every
    // start but the harnesses' (bootstrap_database).
    config.test_database_allowed = true;
    // The providers of this run are made up: Google and the others are not
    // asked about them.
    config.service_keys_checked = false;

    const upstream = await create_echo_server();

    const listening = once(upstream, 'listening');
    upstream.listen(0, '127.0.0.1');
    await listening;

    config.upstream.url = `http://127.0.0.1:${upstream.address().port}`;

    for (const signal of ['SIGINT', 'SIGTERM']) {
        process.once(signal, function () {
            upstream.wss.close();
            upstream.close();
        });
    }

    // The run's own folders for the photos it saves, removed as it stops:
    // the configuration names data/'s, the developer's. Set before the app is
    // required: routes/profile.js gives multer its folder once, when it is
    // first required. The day log stays in data/logs, where it is read after
    // a run. The stop is a SIGTERM (gracefulShutdown in playwright.config.js).
    const files_dir = fs.mkdtempSync(path.join(os.tmpdir(), 'authwall-e2e-files-'));
    process.once('exit', () => fs.rmSync(files_dir, {recursive: true, force: true}));
    config.uploads_dir = path.join(files_dir, 'uploads');
    config.temp_uploads_dir = path.join(files_dir, 'temp-uploads');
    fs.mkdirSync(config.uploads_dir);
    fs.mkdirSync(config.temp_uploads_dir);

    require('../../src/index');
}

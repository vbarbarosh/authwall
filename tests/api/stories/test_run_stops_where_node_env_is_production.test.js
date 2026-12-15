const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const knex = require('knex');
const knexfile = require('../../../knexfile');
const os = require('os');
const path = require('path');

const MESSAGE = 'Tests do not run where NODE_ENV=production: unset it to run them.';
const MOCHA_BIN = require.resolve('mocha/bin/mocha.js');
const PLAYWRIGHT_BIN = require.resolve('@playwright/test/cli');
const ROOT = path.resolve(__dirname, '../../..');

describe('Test run stops where NODE_ENV is production | stories', function () {

    this.timeout(60000);

    it('stops the unit suite before it reads a setting', async function () {
        await using dir = await make_run_dir();
        const run = await run_node(dir, {NODE_ENV: 'production'}, [MOCHA_BIN, '--no-package', '--config', dir.unit_config_file]);
        assert_refused(run);
        assert.deepStrictEqual(await read_tables(dir.db_file), []);
    });

    it('stops the API suite before it takes the empty database', async function () {
        await using dir = await make_run_dir();
        const run = await run_node(dir, {NODE_ENV: 'production'}, [MOCHA_BIN, '--no-package', '--config', dir.api_config_file]);
        assert_refused(run);
        assert.deepStrictEqual(await read_tables(dir.db_file), []);
    });

    // As `playwright test` reads its configuration: --list starts no
    // server and no browser where the run is not stopped.
    it('stops the e2e run before it starts a server', async function () {
        await using dir = await make_run_dir();
        const run = await run_node(dir, {NODE_ENV: 'production'}, [PLAYWRIGHT_BIN, 'test', '--list', '--config', path.join(ROOT, 'playwright.config.js')]);
        assert_refused(run);
        assert.deepStrictEqual(await read_tables(dir.db_file), []);
    });

    it('stops at Production or production with spaces around it', async function () {
        await using dir = await make_run_dir();
        for (const node_env of ['Production', 'PRODUCTION', ' production ']) {
            const run = await run_node(dir, {NODE_ENV: node_env}, [MOCHA_BIN, '--no-package', '--config', dir.api_config_file]);
            assert_refused(run);
        }
        assert.deepStrictEqual(await read_tables(dir.db_file), []);
    });

    it('runs where NODE_ENV is anything else', async function () {
        await using dir = await make_run_dir();
        for (const node_env of ['', 'development', 'test', 'prod']) {
            const run = await run_node(dir, {NODE_ENV: node_env}, [MOCHA_BIN, '--no-package', '--config', dir.unit_config_file]);
            assert.strictEqual(run.code, 0, run.output);
            assert.match(run.output, /1 passing/);
        }
    });

});

// One line, the refusal, first, and exit code 1: no stack, nothing run
function assert_refused(run)
{
    assert.strictEqual(run.code, 1, run.output);
    assert.strictEqual(run.output.split('\n')[0], MESSAGE, run.output);
}

// A folder with an empty database, and the unit and API configurations
// with a spec of one test that does nothing
async function make_run_dir()
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-production-run-'));
    const db_file = path.join(dir, 'install.sqlite3');
    await fs.writeFile(db_file, '');
    const spec_file = path.join(dir, 'does_nothing.js');
    await fs.writeFile(spec_file, `describe('the run', function () {\n    it('does nothing', function () {});\n});\n`);
    const unit_config_file = path.join(dir, 'mocha.unit.config.js');
    await fs.writeFile(unit_config_file, `module.exports = {...require(${JSON.stringify(path.join(ROOT, 'mocha.unit.js'))}), spec: [${JSON.stringify(spec_file)}]};\n`);
    const api_config_file = path.join(dir, 'mocha.api.config.js');
    await fs.writeFile(api_config_file, `module.exports = {...require(${JSON.stringify(path.join(ROOT, 'mocha.api.js'))}), spec: [${JSON.stringify(spec_file)}]};\n`);
    return {
        path: dir,
        db_file,
        unit_config_file,
        api_config_file,
        [Symbol.asyncDispose]: () => fs.rm(dir, {recursive: true, force: true}),
    };
}

async function read_tables(file)
{
    const db = knex({...knexfile.sqlite, connection: {filename: file}});
    try {
        const rows = await db.raw(`select name from sqlite_master where type = 'table'`);
        return rows.map(v => v.name);
    }
    finally {
        await db.destroy();
    }
}

// Node in the folder, with none of this run's AUTHWALL_ settings: the
// folder's database exported as AUTHWALL_DB, and the case's NODE_ENV.
// Killed after 30 seconds.
function run_node(dir, env, args)
{
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    return new Promise(function (resolve) {
        const chunks = [];
        const child = child_process.spawn(process.execPath, args, {cwd: dir.path, env: {...clean_env, AUTHWALL_DB: `sqlite://${dir.db_file}`, ...env}});
        const timer = setTimeout(() => child.kill('SIGKILL'), 30000);
        child.stdout.on('data', v => chunks.push(v));
        child.stderr.on('data', v => chunks.push(v));
        child.on('close', function (code, signal) {
            clearTimeout(timer);
            resolve({code: code ?? signal, output: Buffer.concat(chunks).toString()});
        });
    });
}

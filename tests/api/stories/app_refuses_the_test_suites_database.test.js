const assert = require('assert');
const child_process = require('child_process');
const const_test_database = require('../../../src/helpers/const/const_test_database');
const fs = require('fs/promises');
const hold_port = require('../../hold_port');
const knex = require('knex');
const knexfile = require('../../../knexfile');
const os = require('os');
const path = require('path');
const wait_for_authwall_ready = require('../../wait_for_authwall_ready');

const MOCHA_BIN = require.resolve('mocha/bin/mocha.js');
const ROOT = path.resolve(__dirname, '../../..');
const SEED = 'ann:ann-pass-1;bob:bob-pass-1;cid:cid-pass-1';

// See app_refuses_the_test_suites_database.md.
describe('App refuses the test suites\' database | stories', function () {

    this.timeout(60000);

    it('stops the start on the database a test run made, naming it, before it adds Ben\'s three users (AW-129)', async function () {
        await using dir = await make_test_run_database();
        const run = await start_authwall(dir, 'src/index.js');
        assert.ok(!run.healthy && (run.code !== 0), run.output.slice(-600));
        assert.ok(run.output.includes(`AUTHWALL_DB: SQLite 3 ${dir.db_file} holds the table "${const_test_database.mark_table}", so it is the test suites' own: their next run empties it, and an e2e run leaves accounts with known passwords in it. Name an empty database in AUTHWALL_DB`), run.output.slice(-600));
        assert.strictEqual(await users_count(dir), 0);
    });

    it('starts there, with Ben\'s three users, when a harness of the suites says so', async function () {
        await using dir = await make_test_run_database();
        const run = await start_authwall(dir, 'tests/start_on_test_database.js');
        assert.ok(run.healthy, run.output.slice(-600));
        assert.strictEqual(await users_count(dir), 3);
    });

});

// A SQLite file one run of the API harness made: marked, migrated, its
// tables emptied after its one [concurrent] test, as a full run leaves it.
async function make_test_run_database()
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-suites-db-'));
    const out = {
        path: dir,
        db_file: path.join(dir, 'app.sqlite3'),
        [Symbol.asyncDispose]: () => fs.rm(dir, {recursive: true, force: true}),
    };
    const spec_file = path.join(dir, 'empties_its_tables.js');
    await fs.writeFile(spec_file, `describe('the harness', function () {\n    it('[concurrent] empties the tables after this test', function () {});\n});\n`);
    const mocha_config_file = path.join(dir, 'mocha.config.js');
    await fs.writeFile(mocha_config_file, `module.exports = {...require(${JSON.stringify(path.join(ROOT, 'mocha.api.js'))}), spec: [${JSON.stringify(spec_file)}]};\n`);
    const run = await run_node(dir, [MOCHA_BIN, '--no-package', '--config', mocha_config_file], {AUTHWALL_DB: `sqlite://${out.db_file}`});
    assert.strictEqual(run.code, 0, run.output);
    return out;
}

// Authwall started on that file from the checkout, by this script, seeding
// Ben's three users: until it says it listens, or until it exits.
async function start_authwall(dir, script)
{
    const port = await hold_port();
    const env = {AUTHWALL_DB: `sqlite://${dir.db_file}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), AUTHWALL_SEED: SEED, LISTEN: '127.0.0.1', PORT: String(port)};
    return run_node(ROOT, [script], env);
}

async function users_count(dir)
{
    const db = knex({...knexfile.sqlite, connection: {filename: dir.db_file}});
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    const row = await db('users').count({n: '*'}).first();
    return Number(row.n);
}

// Node in cwd with none of this run's AUTHWALL_ settings, only the case's.
// A server is sent SIGTERM once it says it listens.
function run_node(cwd, args, env)
{
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    return new Promise(function (resolve) {
        let healthy = false;

        const chunks = [];
        const child = child_process.spawn(process.execPath, args, {cwd, env: {...clean_env, ...env}});
        child.stdout.on('data', v => chunks.push(v));
        child.stderr.on('data', v => chunks.push(v));
        child.on('close', function (code, signal) {
            resolve({code: code ?? signal, healthy, output: Buffer.concat(chunks).toString()});
        });
        wait_for_ready();
        async function wait_for_ready() {
            healthy = await wait_for_authwall_ready(child);
            if (healthy) {
                child.kill('SIGTERM');
            }
        }
    });
}

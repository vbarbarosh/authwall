const assert = require('assert');
const bin_run = require('../bin_run');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');

// A path of AUTHWALL_DB mistyped, or a container run without its data
// folder: the commands that work on what an Authwall has kept say that the
// file is not there. An empty one was made in its place, and the rollback
// found "Nothing to roll back" in it.
describe('A database file that is not there is told, and not made', function () {

    for (const [name, ...args] of [
        ['migrate-rollback'],
        ['migrate-rollback', '--yes'],
        ['activity-summary'],
        ['activity-summary', '--json'],
        ['provider-connect', 'google', 'ann@authwall.test'],
        ['account-remove', 'ann'],
        ['password-set', 'ann'],
    ]) {
        it(`bin/${[name, ...args].join(' ')}`, async function () {
            await using dir = await make_temp_dir();
            const file = path.join(dir.path, 'mistyped.sqlite3');
            const run = await bin_run(name, args, {env: {AUTHWALL_DB: `sqlite://${file}`}});
            assert.strictEqual(run.output, `AUTHWALL_DB: the SQLite file ${file} is not there: check its path, and that the data folder is mounted\n`);
            assert.strictEqual(run.code, 1);
            assert.deepStrictEqual(await fs.readdir(dir.path), []);
        });
    }

});

async function make_temp_dir()
{
    const dir_path = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-no-database-'));
    return {path: dir_path, [Symbol.asyncDispose]: () => fs.rm(dir_path, {recursive: true, force: true})};
}

const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const util = require('util');

const CONFIG_FILE = path.resolve(__dirname, '../../../playwright.config.js');

describe('E2e run starts on a database of its own | stories', function () {

    this.timeout(30000);

    it('gives each run a file of its own, gone when the run ends', async function () {
        const first = await e2e_config_load({});
        const second = await e2e_config_load({});
        assert.notStrictEqual(first.file, second.file);
        for (const run of [first, second]) {
            const run_dir = path.dirname(run.file);
            assert.strictEqual(path.dirname(run_dir), os.tmpdir());
            await assert.rejects(fs.access(run_dir), {code: 'ENOENT'});
        }
    });

    it('takes the database an exported AUTHWALL_DB names and keeps it', async function () {
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-own-db-'));
        await using _ = {[Symbol.asyncDispose]: () => fs.rm(dir, {recursive: true, force: true})};
        const file = path.join(dir, 'own.sqlite3');
        const run = await e2e_config_load({AUTHWALL_DB: `sqlite://${file}`});
        assert.strictEqual(run.file, file);
        await fs.access(file);
    });

});

// The e2e config loaded by a Node of its own, as a run's runner loads it,
// with none of this run's AUTHWALL_ settings: the file its server gets,
// written as the server writes it, and looked at after the run has ended.
async function e2e_config_load(env)
{
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const script = `const url = require(${JSON.stringify(CONFIG_FILE)}).webServer[0].env.AUTHWALL_DB;
const file = url.slice('sqlite://'.length);
require('fs').writeFileSync(file, '', {flag: 'a'});
process.stdout.write(file);`;
    const {stdout} = await util.promisify(child_process.execFile)(process.execPath, ['-e', script], {env: {...clean_env, ...env}});
    return {file: stdout};
}

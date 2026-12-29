const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');

const MOCHA_BIN = require.resolve('mocha/bin/mocha.js');
const PLAYWRIGHT_BIN = require.resolve('@playwright/test/cli');
const PLAYWRIGHT_TEST = require.resolve('@playwright/test');
const ROOT = path.resolve(__dirname, '../../..');

const LOADS_NOT = 'throw new Error(\'This spec does not load\');\n';
const WAITS = `async function waits() {
    require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'folder-of-a-test-'));
    console.log('The test runs');
    await new Promise(v => setTimeout(v, 60000));
}\n`;
const WAITS_IN_MOCHA = `${WAITS}it('waits', waits).timeout(60000);\n`;
const WAITS_IN_PLAYWRIGHT = `${WAITS}require(${JSON.stringify(PLAYWRIGHT_TEST)}).test('waits', waits);\n`;

// See test_run_leaves_no_temp_files.md. Each run is a Node of its own, on
// its suite's configuration and one spec, with a temporary folder of its
// own, looked at once the run has ended.
describe('Test run leaves no temporary files | stories', function () {

    this.timeout(60000);

    it('makes a folder every user enters: run as root, the suite starts Authwall as nobody', async function () {
        const {mode} = await fs.stat(os.tmpdir());
        assert.strictEqual(mode & 0o005, 0o005, `the mode of ${os.tmpdir()} is ${(mode & 0o777).toString(8)}`);
    });

    it('leaves nothing after an API run whose spec does not load', async function () {
        const run = await run_mocha('mocha.api.js', LOADS_NOT);
        assert.match(run.output, /This spec does not load/);
        assert.deepStrictEqual({code: run.code, left: run.left}, {code: 1, left: []});
    });

    it('leaves nothing after a Ctrl+C in an API test', async function () {
        const run = await run_mocha('mocha.api.js', WAITS_IN_MOCHA, 'SIGINT');
        assert.deepStrictEqual({code: run.code, left: run.left}, {code: 130, left: []}, run.output);
    });

    it('leaves nothing after a SIGTERM in an API test', async function () {
        const run = await run_mocha('mocha.api.js', WAITS_IN_MOCHA, 'SIGTERM');
        assert.deepStrictEqual({code: run.code, left: run.left}, {code: 143, left: []}, run.output);
    });

    it('leaves nothing after a Ctrl+C in a unit test', async function () {
        const run = await run_mocha('mocha.unit.js', WAITS_IN_MOCHA, 'SIGINT');
        assert.deepStrictEqual({code: run.code, left: run.left}, {code: 130, left: []}, run.output);
    });

    it('leaves nothing after a Ctrl+C in a browser test', async function () {
        const run = await run_playwright(WAITS_IN_PLAYWRIGHT, 'SIGINT');
        assert.deepStrictEqual({code: run.code, left: run.left}, {code: 130, left: []}, run.output);
    });

    it('leaves nothing after a SIGTERM in a browser test', async function () {
        const run = await run_playwright(WAITS_IN_PLAYWRIGHT, 'SIGTERM');
        assert.deepStrictEqual({code: run.code, left: run.left}, {code: 143, left: []}, run.output);
    });

});

async function run_mocha(suite, spec, signal = null)
{
    const config = `module.exports = {...require(${JSON.stringify(path.join(ROOT, suite))}), spec: [__dirname + '/one.spec.js']};\n`;
    return run_to_its_end([MOCHA_BIN, '--no-package'], {config, spec, signal});
}

// One project and no server: the test opens no browser.
async function run_playwright(spec, signal = null)
{
    const config = `module.exports = {...require(${JSON.stringify(path.join(ROOT, 'playwright.config.js'))}), testDir: __dirname, projects: [{name: 'one'}], webServer: [], reporter: 'line'};\n`;
    return run_to_its_end([PLAYWRIGHT_BIN, 'test'], {config, spec, signal});
}

// A run to its end, with none of this run's AUTHWALL_ settings: its exit
// code, its output and what it left in its temporary folder. A signal is
// sent once the test runs, to the run's whole process group, as a terminal
// sends a Ctrl+C.
async function run_to_its_end(args, {config, spec, signal})
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-run-'));
    await using _ = {[Symbol.asyncDispose]: () => fs.rm(dir, {recursive: true, force: true})};
    const config_file = path.join(dir, 'one.config.js');
    const temp_dir = path.join(dir, 'tmp');
    await fs.mkdir(temp_dir);
    await fs.writeFile(config_file, config);
    await fs.writeFile(path.join(dir, 'one.spec.js'), spec);

    let is_signal_sent = false;
    let output = '';

    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const env = {...clean_env, TMPDIR: temp_dir, PLAYWRIGHT_TRANSFORM_CACHE_DIR: path.join(dir, 'playwright-cache')};
    const child = child_process.spawn(process.execPath, [...args, '--config', config_file], {cwd: dir, env, detached: true});
    for (const stream of [child.stdout, child.stderr]) {
        stream.setEncoding('utf8').on('data', function (chunk) {
            output += chunk;
            if (signal && !is_signal_sent && output.includes('The test runs')) {
                is_signal_sent = true;
                process.kill(-child.pid, signal);
            }
        });
    }
    const code = await new Promise((resolve, reject) => child.on('error', reject).on('close', (v, end_signal) => resolve(v ?? end_signal)));
    return {code, output, left: await fs.readdir(temp_dir)};
}

const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const hold_port = require('../../hold_port');
const os = require('os');
const path = require('path');
const wait_for_authwall_ready = require('../../wait_for_authwall_ready');

const ROOT = path.resolve(__dirname, '../../..');

// See theme_without_spa_stops_the_start.md.
describe('Theme without spa.html stops the start | stories', function () {

    this.timeout(30000);

    it('stops the start, naming the missing page', async function () {
        await using app = await make_app_copy({with_spa: false});
        const run = await start(app.path);
        const spa_file = path.join(app.path, 'design/public_html/spa.html');
        assert.ok(!run.healthy && (run.code !== 0), run.output.slice(-600));
        assert.ok(run.output.includes(`The page folder has no spa.html: ${spa_file} (a theme replaces the folder whole: docs/themes.md)`), run.output.slice(-600));
    });

    it('starts with a theme folder that has its spa.html', async function () {
        await using app = await make_app_copy({with_spa: true});
        const run = await start(app.path);
        assert.ok(run.healthy, run.output.slice(-600));
    });

});

// The app as the Docker recipe runs it, its theme folder in place of
// design/public_html: a logo, and spa.html only when asked. The page
// folder's place is fixed, so the app is copied.
async function make_app_copy({with_spa})
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-theme-'));
    for (const name of ['src', 'config', 'db', 'package.json', 'knexfile.js']) {
        await fs.cp(path.join(ROOT, name), path.join(dir, name), {recursive: true});
    }
    await fs.symlink(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
    const theme = path.join(dir, 'design/public_html');
    await fs.mkdir(theme, {recursive: true});
    await fs.writeFile(path.join(theme, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
    if (with_spa) {
        await fs.copyFile(path.join(ROOT, 'design/public_html/spa.html'), path.join(theme, 'spa.html'));
    }
    return {
        path: dir,
        [Symbol.asyncDispose]: async function () {
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
}

// Starts src/index.js in the copy with none of this run's AUTHWALL_ settings;
// sent SIGTERM once it says it listens.
async function start(cwd)
{
    const port = await hold_port();
    const env = {AUTHWALL_DB: `sqlite://${path.join(cwd, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port)};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    return new Promise(function (resolve) {
        let healthy = false;

        const chunks = [];
        const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd, env: {...clean_env, ...env}});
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

const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const fs_mkdirp = require('@vbarbarosh/node-helpers/src/fs_mkdirp');
const fs_path_join = require('@vbarbarosh/node-helpers/src/fs_path_join');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const fs_read_utf8 = require('@vbarbarosh/node-helpers/src/fs_read_utf8');
const fs_tempdir = require('@vbarbarosh/node-helpers/src/fs_tempdir');
const fs_write = require('@vbarbarosh/node-helpers/src/fs_write');
const net = require('net');
const pkg = require('../../../package.json');
const promisify = require('../../../src/helpers/promisify');

const ROOT = fs_path_resolve(__dirname, '../../..');

// See theme_page_from_another_release_named_at_start.md.
describe('Theme page from another release named at the start | stories', function () {

    this.timeout(30000);

    it('names a page of another release, and starts', async function () {
        const run = await start_with_theme_page('9.8.7-old');
        assert.ok(run.healthy, run.output.slice(-600));
        assert.ok(run.output.includes(`[theme_page_from_another_release] ⚠️ page=9.8.7-old server=${pkg.version} make the theme again from this release's spa.html: docs/themes.md`), run.output.slice(-600));
    });

    it('names a page that names no release, and starts', async function () {
        const run = await start_with_theme_page(null);
        assert.ok(run.healthy, run.output.slice(-600));
        assert.ok(run.output.includes(`[theme_page_from_another_release] ⚠️ page=none server=${pkg.version} `), run.output.slice(-600));
    });

    it('says nothing of a page of this release', async function () {
        const run = await start_with_theme_page(pkg.version);
        assert.ok(run.healthy, run.output.slice(-600));
        assert.ok(!run.output.includes('[theme_page_from_another_release]'), run.output.slice(-600));
    });

});

// The app as the Docker recipe runs it, its theme folder in place of
// design/public_html: the shipped page, naming the release given, or none.
// The page folder's place is fixed, so the app is copied, into a folder
// removed when the start ends.
async function start_with_theme_page(page_release)
{
    return fs_tempdir(async function (dir) {
        for (const name of ['src', 'config', 'db', 'package.json', 'knexfile.js']) {
            await fs.cp(fs_path_join(ROOT, name), fs_path_join(dir, name), {recursive: true});
        }
        await fs.symlink(fs_path_join(ROOT, 'node_modules'), fs_path_join(dir, 'node_modules'));
        const theme = await fs_mkdirp(fs_path_join(dir, 'design/public_html'));
        const html = await fs_read_utf8(fs_path_join(ROOT, 'design/public_html/spa.html'));
        const meta = (page_release === null) ? '' : `<meta name="authwall-version" content="${page_release}">`;
        await fs_write(fs_path_join(theme, 'spa.html'), html.replace(/<meta name="authwall-version" content="[^"]*">/, meta));
        return start(dir);
    });
}

// Starts src/index.js in the copy with none of this run's AUTHWALL_ settings;
// sent SIGTERM once its health check answers 200.
async function start(cwd)
{
    const port = await find_free_port();
    const env = {AUTHWALL_DB: `sqlite://${fs_path_join(cwd, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port)};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    return new Promise(function (resolve) {
        const chunks = [];
        let healthy = false;
        const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd, env: {...clean_env, ...env}});
        child.stdout.on('data', v => chunks.push(v));
        child.stderr.on('data', v => chunks.push(v));
        child.on('close', function (code, signal) {
            resolve({code: code ?? signal, healthy, output: Buffer.concat(chunks).toString()});
        });
        health_wait_tick();
        async function health_wait_tick() {
            const response = await fetch(`http://127.0.0.1:${port}/auth/health`).catch(() => null);
            if (response?.status === 200) {
                healthy = true;
                child.kill('SIGTERM');
                return;
            }
            if (child.exitCode === null) {
                setTimeout(health_wait_tick, 100);
            }
        }
    });
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

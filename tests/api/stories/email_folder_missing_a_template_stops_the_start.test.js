const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');

// See email_folder_missing_a_template_stops_the_start.md.
describe('Email folder missing a template stops the start | stories', function () {

    this.timeout(30000);

    it('stops the start with a mailer on, naming every missing template', async function () {
        await using app = await make_app_copy({missing: ['magic-link.txt', 'magic-link-without-code.txt']});
        const run = await start(app.path, {AUTHWALL_MAILER: 'fake'});
        const emails_dir = path.join(app.path, 'design/emails');
        assert.ok(!run.healthy && run.code !== 0, run.output.slice(-600));
        assert.ok(run.output.includes(`The email folder has no magic-link-without-code.txt, magic-link.txt: ${emails_dir} (a folder mounted over design/emails replaces it whole: docs/emails.md)`), run.output.slice(-600));
    });

    it('starts with a mailer on and every template there', async function () {
        await using app = await make_app_copy({missing: []});
        const run = await start(app.path, {AUTHWALL_MAILER: 'fake'});
        assert.ok(run.healthy, run.output.slice(-600));
    });

    it('starts with no mailer, no email ever sent', async function () {
        await using app = await make_app_copy({missing: ['magic-link.txt', 'magic-link-without-code.txt']});
        const run = await start(app.path, {});
        assert.ok(run.healthy, run.output.slice(-600));
    });

});

// The app as the Docker recipe runs it, a folder of templates mounted
// over design/emails with the named files left out. The folder's place is
// fixed, so the app is copied.
async function make_app_copy({missing})
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-emails-'));
    for (const name of ['src', 'config', 'db', 'design/public_html', 'design/emails', 'package.json', 'knexfile.js']) {
        await fs.cp(path.join(ROOT, name), path.join(dir, name), {recursive: true});
    }
    await fs.symlink(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
    for (const name of missing) {
        await fs.rm(path.join(dir, 'design/emails', name));
    }
    return {
        path: dir,
        [Symbol.asyncDispose]: async function () {
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
}

// Starts src/index.js in the copy with none of this run's AUTHWALL_ settings
// but the given ones; sent SIGTERM once its health check answers 200.
async function start(cwd, vars)
{
    const port = await find_free_port();
    const env = {AUTHWALL_DB: `sqlite://${path.join(cwd, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port), ...vars};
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

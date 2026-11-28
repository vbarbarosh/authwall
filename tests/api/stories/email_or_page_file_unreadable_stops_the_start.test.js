const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');

// Root reads any file whatever its mode, and CI runs the suite as root:
// Authwall then starts as nobody, from a copy handed to it before the file's
// mode is taken away, as a folder mounted from a host it may not read.
const NOBODY = (process.getuid() === 0) ? {uid: 65534, gid: 65534} : null;
const USER = NOBODY ?? {uid: process.getuid()};

// See email_or_page_file_unreadable_stops_the_start.md.
describe('Email or page file unreadable stops the start | stories', function () {

    this.timeout(30000);

    it('stops the start with a mailer on when a template cannot be read, naming it', async function () {
        await using app = await make_app_copy('design/emails/magic-link.txt');
        const run = await start(app.path, {AUTHWALL_MAILER: 'fake'});
        assert.ok(!run.healthy && run.code !== 0, run.output.slice(-600));
        assert.ok(run.output.includes(`The email folder has files user ${USER.uid}, which Authwall runs as, cannot read: magic-link.txt: ${path.join(app.path, 'design/emails')} (give them to that user, or make them readable to it: docs/emails.md)`), run.output.slice(-600));
    });

    it('stops the start when the page folder\'s spa.html cannot be read, naming it', async function () {
        await using app = await make_app_copy('design/public_html/spa.html');
        const run = await start(app.path, {});
        assert.ok(!run.healthy && run.code !== 0, run.output.slice(-600));
        assert.ok(run.output.includes(`The page folder's spa.html cannot be read by user ${USER.uid}, which Authwall runs as: ${path.join(app.path, 'design/public_html/spa.html')}`), run.output.slice(-600));
    });

    it('names a missing template and an unreadable one in one line', async function () {
        await using app = await make_app_copy('design/emails/magic-link.txt', 'design/emails/welcome.txt');
        const run = await start(app.path, {AUTHWALL_MAILER: 'fake'});
        assert.ok(run.output.includes('The email folder has no welcome.txt, and has files user'), run.output.slice(-600));
        assert.ok(run.output.includes('cannot read: magic-link.txt:'), run.output.slice(-600));
    });

    it('starts with every file readable', async function () {
        await using app = await make_app_copy(null);
        const run = await start(app.path, {AUTHWALL_MAILER: 'fake'});
        assert.ok(run.healthy, run.output.slice(-600));
    });

});

// The app as the Docker recipe runs it, its pages and templates in place,
// one file unreadable to the user Authwall runs as and one left out when
// named. The folders' places are fixed, so the app is copied.
async function make_app_copy(unreadable, missing = null)
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-unreadable-'));
    await fs.chmod(dir, 0o755);
    for (const name of ['src', 'config', 'db', 'design/public_html', 'design/emails', 'package.json', 'knexfile.js']) {
        await fs.cp(path.join(ROOT, name), path.join(dir, name), {recursive: true});
    }
    await fs.symlink(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
    if (missing) {
        await fs.rm(path.join(dir, missing));
    }
    if (NOBODY) {
        await chown_tree(dir, NOBODY);
    }
    if (unreadable) {
        await fs.chmod(path.join(dir, unreadable), 0o000);
    }
    return {
        path: dir,
        [Symbol.asyncDispose]: async function () {
            if (unreadable) {
                await fs.chmod(path.join(dir, unreadable), 0o644);
            }
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
}

// Hands every file and folder of the copy to the user, the link to
// node_modules itself and not what it points to.
async function chown_tree(dir, user)
{
    await fs.lchown(dir, user.uid, user.gid);
    for (const entry of await fs.readdir(dir, {withFileTypes: true})) {
        const name = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            await chown_tree(name, user);
        }
        else {
            await fs.lchown(name, user.uid, user.gid);
        }
    }
}

// Starts src/index.js in the copy with none of this run's AUTHWALL_ settings
// but the given ones, as nobody under root; sent SIGTERM once its health
// check answers 200.
async function start(cwd, vars)
{
    const port = await find_free_port();
    const env = {AUTHWALL_DB: `sqlite://${path.join(cwd, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port), ...vars};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    return new Promise(function (resolve) {
        const chunks = [];
        let healthy = false;
        const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd, env: {...clean_env, ...env}, ...NOBODY});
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

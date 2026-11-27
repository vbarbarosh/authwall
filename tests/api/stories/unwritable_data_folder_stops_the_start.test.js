const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');

// Root writes any folder whatever its mode, and CI runs the suite as root:
// Authwall then starts as nobody, and the data folder is handed to it
// before its mode is taken away, as a folder its user does not own.
const NOBODY = (process.getuid() === 0) ? {uid: 65534, gid: 65534} : null;
const USER = NOBODY ?? {uid: process.getuid(), gid: process.getgid()};

// See unwritable_data_folder_stops_the_start.md.
describe('Unwritable data folder stops the start | stories', function () {

    this.timeout(30000);

    it('stops the start when the data folder cannot be written, naming it and the chown', async function () {
        await using app = await make_app_copy(async function (data) {
            await fs.chmod(data, 0o555);
        });
        const run = await start(app.path);
        assert.ok(!run.healthy && run.code !== 0, run.output.slice(-600));
        assert.ok(run.output.includes(`The data folder ${app.data} cannot be written by user ${USER.uid}, which Authwall runs as: chown -R ${USER.uid}:${USER.gid} the data folder ${app.data}, or the host folder mounted there (docs/getting-started.md, Where data lives)`), run.output.slice(-600));
    });

    it('stops the start when a folder of it cannot be written, naming that folder', async function () {
        await using app = await make_app_copy(async function (data) {
            await fs.mkdir(path.join(data, 'uploads'));
            await fs.chmod(path.join(data, 'uploads'), 0o555);
        });
        const run = await start(app.path);
        assert.ok(!run.healthy && run.code !== 0, run.output.slice(-600));
        assert.ok(run.output.includes(`The folder ${path.join(app.data, 'uploads')} cannot be written by user ${USER.uid}`), run.output.slice(-600));
    });

    it('stops the start when the secret key cannot be read, naming it', async function () {
        await using app = await make_app_copy(async function (data) {
            await fs.writeFile(path.join(data, 'secret.key'), `${'a'.repeat(32)}\n`, {mode: 0o000});
        });
        const run = await start(app.path);
        assert.ok(!run.healthy && run.code !== 0, run.output.slice(-600));
        assert.ok(run.output.includes(`The secret key ${path.join(app.data, 'secret.key')} cannot be read by user ${USER.uid}`), run.output.slice(-600));
    });

    it('starts with a data folder it can write', async function () {
        await using app = await make_app_copy(async function () {});
        const run = await start(app.path);
        assert.ok(run.healthy, run.output.slice(-600));
    });

});

// The app as the image holds it, its data folder empty but for what
// prepare puts there, owned by the user Authwall runs as.
async function make_app_copy(prepare)
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-data-'));
    await fs.chmod(dir, 0o755);
    for (const name of ['src', 'config', 'db', 'design', 'package.json', 'knexfile.js']) {
        await fs.cp(path.join(ROOT, name), path.join(dir, name), {recursive: true});
    }
    await fs.symlink(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
    const data = path.join(dir, 'data');
    await fs.mkdir(data);
    await prepare(data);
    if (NOBODY) {
        await chown_tree(data, NOBODY);
    }
    return {
        path: dir,
        data,
        [Symbol.asyncDispose]: async function () {
            await chmod_tree(data);
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
}

async function chown_tree(dir, user)
{
    await fs.chown(dir, user.uid, user.gid);
    for (const name of await fs.readdir(dir)) {
        await fs.chown(path.join(dir, name), user.uid, user.gid);
    }
}

// Gives back the modes the cases took away, so the copy can be removed.
async function chmod_tree(dir)
{
    await fs.chmod(dir, 0o755);
    for (const entry of await fs.readdir(dir, {withFileTypes: true})) {
        await fs.chmod(path.join(dir, entry.name), entry.isDirectory() ? 0o755 : 0o644);
    }
}

// Starts src/index.js in the copy as the image does (its default database in
// data/, the stdout logger), as nobody under root; sent SIGTERM once its
// health check answers 200.
async function start(cwd)
{
    const port = await find_free_port();
    const env = {AUTHWALL_LOGGER: 'stdout', AUTHWALL_TRUST_PROXY: 'none', LISTEN: '127.0.0.1', PORT: String(port)};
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

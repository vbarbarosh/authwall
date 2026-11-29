const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');

// See theme_file_never_answers_for_a_route.md.
describe('Theme file never answers for a route | stories', function () {

    this.timeout(30000);

    it('keeps /auth/sidecar refusing an anonymous request with sidecar.html in the theme', async function () {
        await using authwall = await start_authwall_with_theme(['sidecar.html']);
        for (const url_path of ['/auth/sidecar', '/auth/SIDECAR', '/auth/sidecar/']) {
            const answer = await authwall.get(url_path, {'x-original-uri': '/private'});
            assert.strictEqual(answer.status, 401, url_path);
        }
    });

    it('answers /auth/status as itself with status.html in the theme', async function () {
        await using authwall = await start_authwall_with_theme(['status.html']);
        const answer = await authwall.get('/auth/status');
        assert.strictEqual(answer.status, 200);
        assert.match(answer.type, /^application\/json/);
    });

    it('sends nobody at /auth/profile to sign in with profile.html in the theme', async function () {
        await using authwall = await start_authwall_with_theme(['profile.html']);
        const answer = await authwall.get('/auth/profile');
        assert.strictEqual(answer.status, 302);
        assert.match(answer.location, /^\/auth\/sign-in\?/);
    });

    it('still serves a theme page named as no route', async function () {
        await using authwall = await start_authwall_with_theme(['hello.html']);
        const answer = await authwall.get('/auth/hello');
        assert.strictEqual(answer.status, 200);
        assert.strictEqual(answer.body, '<p>a page of the theme</p>');
    });

    it('refuses an anonymous request at /auth/sidecar with the shipped pages', async function () {
        await using authwall = await start_authwall_with_theme([]);
        const answer = await authwall.get('/auth/sidecar', {'x-original-uri': '/private'});
        assert.strictEqual(answer.status, 401);
    });

});

// Authwall started from a copy of the app whose page folder holds these
// files too, each a small page of the theme, once its health check answers;
// get() asks it for a path and stops at a redirect.
async function start_authwall_with_theme(names)
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-theme-'));
    for (const name of ['src', 'config', 'db', 'package.json', 'knexfile.js', 'design']) {
        await fs.cp(path.join(ROOT, name), path.join(dir, name), {recursive: true});
    }
    await fs.symlink(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
    for (const name of names) {
        await fs.writeFile(path.join(dir, 'design/public_html', name), '<p>a page of the theme</p>');
    }
    const port = await find_free_port();
    const env = {
        AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`,
        AUTHWALL_LOGGER: 'stdout',
        AUTHWALL_SECRET: 'a'.repeat(32),
        AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:9',
        LISTEN: '127.0.0.1',
        PORT: String(port),
    };
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: dir, env: {...clean_env, ...env}, stdio: 'ignore'});
    const ended = new Promise(v => child.on('close', v));
    const out = {
        get: async function (url_path, headers = {}) {
            const response = await fetch(`http://127.0.0.1:${port}${url_path}`, {headers, redirect: 'manual'});
            return {
                status: response.status,
                type: response.headers.get('content-type') ?? '',
                location: response.headers.get('location') ?? '',
                body: await response.text(),
            };
        },
        [Symbol.asyncDispose]: async function () {
            if (child.exitCode === null) {
                child.kill('SIGKILL');
            }
            await ended;
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
    if (!await health_wait(`http://127.0.0.1:${port}/auth/health`, child)) {
        await out[Symbol.asyncDispose]();
        throw new Error('Authwall did not start');
    }
    return out;
}

// True once the health check answers 200; false once the process has exited.
async function health_wait(url, child)
{
    for (let i = 0; i < 300; i++) {
        const response = await fetch(url).catch(() => null);
        if (response?.status === 200) {
            return true;
        }
        if (child.exitCode !== null) {
            return false;
        }
        await new Promise(v => setTimeout(v, 100));
    }
    return false;
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

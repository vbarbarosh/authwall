const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const hold_port = require('../../hold_port');
const os = require('os');
const path = require('path');
const wait_for_authwall_ready = require('../../wait_for_authwall_ready');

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

    it('still serves a theme page named as no route, and starts no session for it', async function () {
        await using authwall = await start_authwall_with_theme(['hello.html']);
        const answer = await authwall.get('/auth/hello');
        assert.strictEqual(answer.status, 200);
        assert.deepStrictEqual(answer.cookies, []);
        assert.strictEqual(answer.body, '<p>a page of the theme</p>');
    });

    it('refuses an anonymous request at /auth/sidecar with the shipped pages', async function () {
        await using authwall = await start_authwall_with_theme([]);
        const answer = await authwall.get('/auth/sidecar', {'x-original-uri': '/private'});
        assert.strictEqual(answer.status, 401);
    });

});

// Authwall started from a copy of the app whose page folder holds these
// files too, each a small page of the theme, once it says it listens; get()
// asks it for a path and stops at a redirect.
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
    const port = await hold_port();
    const env = {
        AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`,
        AUTHWALL_LOGGER: 'stdout',
        AUTHWALL_SECRET: 'a'.repeat(32),
        AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:9',
        LISTEN: '127.0.0.1',
        PORT: String(port),
    };
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: dir, env: {...clean_env, ...env}, stdio: ['ignore', 'pipe', 'ignore']});
    const ended = new Promise(v => child.on('close', v));
    const out = {
        get: async function (url_path, headers = {}) {
            const response = await fetch(`http://127.0.0.1:${port}${url_path}`, {headers, redirect: 'manual'});
            return {
                status: response.status,
                type: response.headers.get('content-type') ?? '',
                location: response.headers.get('location') ?? '',
                cookies: response.headers.getSetCookie(),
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
    if (!await wait_for_authwall_ready(child)) {
        await out[Symbol.asyncDispose]();
        throw new Error('Authwall did not start');
    }
    return out;
}

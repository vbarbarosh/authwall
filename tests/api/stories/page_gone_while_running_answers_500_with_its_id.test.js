const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');

// See page_gone_while_running_answers_500_with_its_id.md.
describe('Page gone while running answers 500 with its id | stories', function () {

    this.timeout(30000);

    it('answers Ann 500 with the id that finds the missing page in the log', async function () {
        await using authwall = await start_running();
        await fs.rm(path.join(authwall.path, 'design/public_html/spa.html'));

        const answer = await authwall.get('/auth/sign-in');
        assert.strictEqual(answer.status, 500, answer.body);
        const [, uid] = answer.body.match(/^An error occurred \[(req_[a-z0-9]+)\]$/) ?? [answer.body, null];
        const lines = authwall.output().split('\n').filter(v => v.includes(`[${uid}]`) && v.includes('[error_handler]'));
        assert.ok(lines.some(v => v.includes('spa.html')), authwall.output().slice(-1500));
    });

    it('answers Bea, signed in, 500 at her profile, never a redirect to itself', async function () {
        await using authwall = await start_running();
        await authwall.sign_up('bea', 'pass1234');
        await fs.rm(path.join(authwall.path, 'design/public_html/spa.html'));

        const answer = await authwall.get('/auth/profile');
        assert.strictEqual(answer.status, 500, `${answer.status} ${answer.location ?? ''} ${answer.body}`);
        assert.match(answer.body, /^An error occurred \[req_[a-z0-9]+\]$/);
    });

});

// A copy of the app, started with its page in place and left running: a
// page removed from the copy is removed while it runs.
async function start_running()
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-page-gone-'));
    for (const name of ['src', 'config', 'db', 'design', 'package.json', 'knexfile.js']) {
        await fs.cp(path.join(ROOT, name), path.join(dir, name), {recursive: true});
    }
    await fs.symlink(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
    const port = await find_free_port();
    const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), AUTHWALL_FLOWS: 'username', LISTEN: '127.0.0.1', PORT: String(port)};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: dir, env: {...clean_env, ...env}});
    const chunks = [];
    child.stdout.on('data', v => chunks.push(v));
    child.stderr.on('data', v => chunks.push(v));
    const ended = new Promise(v => child.on('close', v));
    for (let i = 0; i < 300; i++) {
        const response = await fetch(`http://127.0.0.1:${port}/auth/health`).catch(() => null);
        if (response?.status === 200) {
            break;
        }
        await new Promise(v => setTimeout(v, 100));
    }
    let cookie = '';
    async function request(method, url_path, body) {
        const response = await fetch(`http://127.0.0.1:${port}${url_path}`, {method, redirect: 'manual', headers: {cookie, ...(body ? {'content-type': 'application/json'} : {})}, body: body ? JSON.stringify(body) : undefined});
        const set_cookie = response.headers.getSetCookie().map(v => v.split(';')[0]);
        if (set_cookie.length) {
            cookie = set_cookie.join('; ');
        }
        return {status: response.status, location: response.headers.get('location') ?? undefined, body: await response.text()};
    }
    return {
        path: dir,
        output: () => Buffer.concat(chunks).toString(),
        get: v => request('GET', v),
        sign_up: async function (username, password) {
            const {csrf_token} = JSON.parse((await request('GET', '/auth/status')).body);
            const answer = await request('POST', '/auth/sign-up', {username, password, password_confirm: password, _csrf: csrf_token});
            assert.ok(answer.status < 400, `${answer.status} ${answer.body}`);
        },
        [Symbol.asyncDispose]: async function () {
            child.kill('SIGKILL');
            await ended;
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

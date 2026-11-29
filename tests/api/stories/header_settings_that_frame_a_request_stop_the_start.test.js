const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const http = require('http');
const make_config = require('../../../config/make_config');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');

const BASE = {
    AUTHWALL_SECRET: '12345678901234567890123456789012',
    AUTHWALL_PUBLIC_URL: 'http://authwall.test',
    AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
    AUTHWALL_MAILER: 'fake',
};
const MESSAGE = 'names a header that frames the request or carries its connection (Content-Length, Transfer-Encoding, Connection, Keep-Alive, Upgrade, TE, Trailer, Proxy-Connection, Sec-WebSocket-*): Authwall sends those itself (docs/config.md)';

// See header_settings_that_frame_a_request_stop_the_start.md. A static
// Content-Length cut a client's body short at the app, and the rest of it
// reached the app as a request of its own, with any X-Auth-User it carried.
describe('Header settings that frame a request stop the start | stories', function () {

    this.timeout(30000);

    it('refuses each such header in AUTHWALL_SET_HEADERS, named by its entry\'s number', function () {
        for (const name of ['Content-Length', 'transfer-encoding', 'Connection', 'Keep-Alive', 'Upgrade', 'TE', 'Trailer', 'Proxy-Connection', 'Sec-WebSocket-Key', 'Content_Length']) {
            assert.throws(() => make_config({...BASE, AUTHWALL_SET_HEADERS: `X-Team=notes;${name}=0`}), {message: `AUTHWALL_SET_HEADERS entry 2 ${MESSAGE}`}, name);
        }
    });

    it('refuses each such header in AUTHWALL_UNSET_HEADERS, named by its entry\'s number', function () {
        for (const name of ['Content-Length', 'Connection', 'Upgrade', 'Sec-WebSocket-Version']) {
            assert.throws(() => make_config({...BASE, AUTHWALL_UNSET_HEADERS: `X-Team;${name}`}), {message: `AUTHWALL_UNSET_HEADERS entry 2 ${MESSAGE}`}, name);
        }
    });

    it('loads an ordinary header as before', function () {
        assert.deepStrictEqual(make_config({...BASE, AUTHWALL_SET_HEADERS: 'X-Team=notes'}).upstream.set_headers, [{name: 'X-Team', value: 'notes'}]);
        assert.deepStrictEqual(make_config({...BASE, AUTHWALL_UNSET_HEADERS: 'X-Forwarded-User'}).upstream.unset_headers, ['X-Forwarded-User']);
    });

    it('stops a start with a static Content-Length before any request reaches the app', async function () {
        const seen = [];
        const app = http.createServer(function (req, res) {
            seen.push(`${req.method} ${req.url}`);
            req.resume();
            req.on('end', () => res.end('ok'));
        });
        await promisify(v => app.listen(0, '127.0.0.1', v));
        await using _ = {[Symbol.asyncDispose]: () => promisify(v => app.close(v))};
        const run = await start_authwall(app.address().port, 'Content-Length=0');
        assert.notStrictEqual(run.code, 0, run.output.slice(-600));
        assert.ok(run.output.includes(`AUTHWALL_SET_HEADERS entry 1 ${MESSAGE}`), run.output.slice(-600));
        assert.deepStrictEqual(seen, []);
    });

});

// Authwall started in front of the app with this AUTHWALL_SET_HEADERS,
// waited for until it exits, or for 10 s: its exit code and what it printed.
async function start_authwall(upstream_port, set_headers)
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-headers-'));
    const port = await find_free_port();
    const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`, AUTHWALL_UPSTREAM_URL: `http://127.0.0.1:${upstream_port}`, AUTHWALL_PUBLIC_PATHS: '/pub/*', AUTHWALL_SET_HEADERS: set_headers, LISTEN: '127.0.0.1', PORT: String(port)};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}});
    const chunks = [];
    child.stdout.on('data', v => chunks.push(v));
    child.stderr.on('data', v => chunks.push(v));
    const code = await Promise.race([new Promise(v => child.on('close', v)), new Promise(v => setTimeout(() => v('still running'), 10000))]);
    child.kill('SIGKILL');
    await fs.rm(dir, {recursive: true, force: true});
    return {code, output: Buffer.concat(chunks).toString()};
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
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

// See empty_listen_binds_the_default_address.md. An env file's "LISTEN=", or
// a Compose "LISTEN: ${LISTEN}" with nothing set, passes an empty LISTEN; an
// empty value means "use the default" (src/helpers/strict/is_unset.js), and
// the default bind address from source is 127.0.0.1 (docs/config.md, Server).
describe('Empty LISTEN binds the default address | stories', function () {

    this.timeout(30000);

    it('binds 127.0.0.1 when LISTEN is empty', function () {
        assert.strictEqual(make_config({...BASE, LISTEN: ''}).listen, '127.0.0.1');
    });

    it('binds 127.0.0.1 when LISTEN is unset, and the address given when set', function () {
        assert.strictEqual(make_config({...BASE}).listen, '127.0.0.1');
        assert.strictEqual(make_config({...BASE, LISTEN: '0.0.0.0'}).listen, '0.0.0.0');
    });

    it('starts listening on 127.0.0.1 alone with an empty LISTEN', async function () {
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-listen-'));
        await using _ = {[Symbol.asyncDispose]: () => fs.rm(dir, {recursive: true, force: true})};
        const port = await find_free_port();
        const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`, LISTEN: '', PORT: String(port)};
        const output = await ready_line(env);
        assert.ok(output.includes(`[authwall_ready] Listening to 127.0.0.1:${port}`), output.slice(-600));
    });

});

// What Authwall printed until it said it was listening, or exited, or 10 s
// passed; it is stopped after.
async function ready_line(vars)
{
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_') && (v[0] !== 'LISTEN')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...vars}});
    const chunks = [];
    const ready = new Promise(function (resolve) {
        child.stdout.on('data', function (chunk) {
            chunks.push(chunk);
            if (Buffer.concat(chunks).toString().includes('[authwall_ready]')) {
                resolve();
            }
        });
        child.on('close', resolve);
    });
    child.stderr.on('data', v => chunks.push(v));
    await Promise.race([ready, new Promise(v => setTimeout(v, 10000))]);
    child.kill('SIGKILL');
    return Buffer.concat(chunks).toString();
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

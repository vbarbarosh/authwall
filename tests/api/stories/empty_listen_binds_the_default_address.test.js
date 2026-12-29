const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const hold_port = require('../../hold_port');
const is_ipv6_loopback_here = require('../../is_ipv6_loopback_here');
const make_config = require('../../../config/make_config');
const os = require('os');
const path = require('path');
const wait_for_authwall_ready = require('../../wait_for_authwall_ready');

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
        await using authwall = await start_authwall('', process.execPath, ['src/index.js']);
        assert.ok(authwall.output.includes(`[authwall_ready] Listening to 127.0.0.1:${authwall.port}`), authwall.output.slice(-600));
    });

    for (const name of ['unset', 'blank']) {
        it(`answers by IPv6 and by IPv4 as the image starts it, LISTEN ${name}`, async function () {
            if (!is_ipv6_loopback_here()) {
                this.skip();
            }
            const dockerfile = await fs.readFile(path.join(ROOT, 'Dockerfile'), 'utf8');
            const listen = (name === 'blank') ? '' : dockerfile.match(/^ENV LISTEN=(\S+)/m)[1];
            const [command, ...args] = JSON.parse(dockerfile.match(/^CMD (\[.*\])$/m)[1]);
            await using authwall = await start_authwall(listen, command, args);
            assert.strictEqual(await health_answer('127.0.0.1', authwall.port), 'OK');
            assert.strictEqual(await health_answer('[::1]', authwall.port), 'OK');
        });
    }

});

// Authwall started by this command, with a new database, and what it had
// printed when it said it was listening, or exited.
async function start_authwall(listen, command, args)
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-listen-'));
    const port = await hold_port();
    const env = {
        ...Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_'))),
        AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`,
        AUTHWALL_LOGGER: 'stdout',
        AUTHWALL_SECRET: 'a'.repeat(32),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`,
        LISTEN: listen,
        PATH: `${path.dirname(process.execPath)}:${process.env.PATH}`,
        PORT: String(port),
    };
    const child = child_process.spawn(command, args, {cwd: ROOT, env});
    const chunks = [];
    child.stdout.on('data', v => chunks.push(v));
    child.stderr.on('data', v => chunks.push(v));
    await wait_for_authwall_ready(child);
    return {
        port,
        output: Buffer.concat(chunks).toString(),
        [Symbol.asyncDispose]: async function () {
            child.kill('SIGKILL');
            await new Promise(v => (child.exitCode === null) ? child.once('close', v) : v());
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
}

// What /auth/health answers at this host, or why nothing did
async function health_answer(host, port)
{
    try {
        const res = await fetch(`http://${host}:${port}/auth/health`);
        return await res.text();
    }
    catch (error) {
        const {code} = error.cause ?? {};
        return code ?? error.message;
    }
}

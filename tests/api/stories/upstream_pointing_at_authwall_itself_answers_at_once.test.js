const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const hold_port = require('../../hold_port');
const http = require('http');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');
const wait_for_authwall_ready = require('../../wait_for_authwall_ready');

const ROOT = path.resolve(__dirname, '../../..');

// See upstream_pointing_at_authwall_itself_answers_at_once.md.
describe('Upstream pointing at Authwall itself answers at once | stories', function () {

    this.timeout(30000);

    it('stops the start when the upstream is the address Authwall listens on', async function () {
        const port = await hold_port();
        await using authwall = await start_authwall({LISTEN: '127.0.0.1', PORT: String(port), AUTHWALL_UPSTREAM_URL: `http://127.0.0.1:${port}`});
        assert.strictEqual(await authwall.healthy, false, 'it started and listened');
        const run = await authwall.ended;
        assert.ok(run.code !== 0, run.output.slice(-600));
        assert.ok(run.output.includes(`AUTHWALL_UPSTREAM_URL http://127.0.0.1:${port} is Authwall's own address, where it listens`), run.output.slice(-600));
    });

    it('answers 508 at once when the upstream is Authwall under another name', async function () {
        const port = await hold_port();
        await using authwall = await start_authwall({LISTEN: '0.0.0.0', PORT: String(port), AUTHWALL_UPSTREAM_URL: `http://127.0.0.2:${port}`});
        assert.strictEqual(await authwall.healthy, true);
        const answer = await get_within(port, '/pub/x', 3000);
        assert.strictEqual(answer.status, 508);
        assert.strictEqual(answer.body, 'Loop Detected: AUTHWALL_UPSTREAM_URL points at Authwall itself');
    });

    it('never shows the password the upstream\'s address holds', async function () {
        let answer = null;

        const port = await hold_port();
        const authwall = await start_authwall({LISTEN: '0.0.0.0', PORT: String(port), AUTHWALL_UPSTREAM_URL: `http://svc:S3cret@127.0.0.2:${port}`});
        try {
            assert.strictEqual(await authwall.healthy, true);
            answer = await get_within(port, '/pub/x', 3000);
        }
        finally {
            await authwall[Symbol.asyncDispose]();
        }
        assert.strictEqual(answer.status, 508);
        assert.ok(!answer.body.includes('S3cret'), answer.body);
        const lines = (await authwall.ended).output.split('\n').filter(v => v.includes('[upstream_loop]') || v.includes('[error_handler]'));
        assert.ok(lines.length > 0, 'the loop is logged');
        assert.ok(lines.every(v => !v.includes('S3cret')), lines.join('\n'));
    });

    it('answers from another server as before', async function () {
        const app = http.createServer(function (req, res) {
            res.end('app');
        });
        await promisify(v => app.listen(0, '127.0.0.1', v));
        try {
            const port = await hold_port();
            await using authwall = await start_authwall({LISTEN: '127.0.0.1', PORT: String(port), AUTHWALL_UPSTREAM_URL: `http://127.0.0.1:${app.address().port}`});
            assert.strictEqual(await authwall.healthy, true);
            const answer = await get_within(port, '/pub/x', 3000);
            assert.strictEqual(answer.status, 200);
            assert.strictEqual(answer.body, 'app');
        }
        finally {
            await promisify(v => app.close(v));
        }
    });

});

// Authwall with these settings and a public path /pub/*: `healthy` is true
// once it says it listens, false if it exits first; `ended` settles once it
// exits.
async function start_authwall(vars)
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-loop-'));
    const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${vars.PORT}`, AUTHWALL_PUBLIC_PATHS: '/pub/*', ...vars};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}});
    const chunks = [];
    child.stdout.on('data', v => chunks.push(v));
    child.stderr.on('data', v => chunks.push(v));
    const ended = new Promise(function (resolve) {
        child.on('close', function (code, signal) {
            resolve({code: code ?? signal, output: Buffer.concat(chunks).toString()});
        });
    });
    return {
        ended,
        healthy: wait_for_authwall_ready(child),
        [Symbol.asyncDispose]: async function () {
            if (child.exitCode === null) {
                child.kill('SIGKILL');
            }
            await ended;
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
}

// The answer to a GET within this time: its status and body, or null.
function get_within(port, url_path, timeout_ms)
{
    return new Promise(function (resolve) {
        const req = http.get({host: '127.0.0.1', port, path: url_path, timeout: timeout_ms}, function (res) {
            const chunks = [];
            res.on('data', v => chunks.push(v));
            res.on('end', () => resolve({status: res.statusCode, body: Buffer.concat(chunks).toString()}));
        });
        req.on('timeout', function () {
            req.destroy();
            resolve({status: null, body: ''});
        });
        req.on('error', () => resolve({status: null, body: ''}));
    });
}

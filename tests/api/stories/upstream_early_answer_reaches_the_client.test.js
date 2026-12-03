const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');
const UPLOAD_SIZE = 5*1024*1024;

// See upstream_early_answer_reaches_the_client.md.
describe('Upstream early answer reaches the client | stories', function () {

    this.timeout(30000);

    it('passes on the 413 of an app that answers before reading the upload and closes', async function () {
        await using app = await start_app(function (req, res) {
            res.writeHead(413, {'content-type': 'text/plain', connection: 'close'});
            res.end('too big');
            req.resume();
        });
        await using authwall = await start_authwall(app.port);
        const answer = await post_upload(authwall.port, UPLOAD_SIZE);
        assert.deepStrictEqual(answer, {status: 413, body: 'too big'});
        assert.ok(!authwall.output().includes('[error_handler]'), authwall.output().slice(-600));
    });

    it('passes on the 413 to each of ten uploads at once, the app closing without a word', async function () {
        await using app = await start_app(function (req, res) {
            res.writeHead(413, {'content-type': 'text/plain'});
            res.end('too big', () => req.socket.destroy());
        });
        await using authwall = await start_authwall(app.port);
        const answers = await Promise.all(Array.from({length: 10}, () => post_upload(authwall.port, UPLOAD_SIZE)));
        assert.deepStrictEqual(answers, Array(10).fill({status: 413, body: 'too big'}));
        assert.ok(!authwall.output().includes('[error_handler]'), authwall.output().slice(-600));
    });

    it('answers 502 at once for an app that closes without an answer', async function () {
        await using app = await start_app(function (req) {
            req.once('data', () => req.socket.destroy());
        });
        await using authwall = await start_authwall(app.port);
        const started = Date.now();
        const answer = await post_upload(authwall.port, UPLOAD_SIZE);
        assert.deepStrictEqual(answer, {status: 502, body: 'Upstream service unavailable'});
        assert.ok(Date.now() - started < 5000, `answered in ${Date.now() - started} ms`);
    });

    it('passes on the 413 of an app that reads the upload first', async function () {
        await using app = await start_app(function (req, res) {
            res.writeHead(413, {'content-type': 'text/plain'});
            res.end('too big');
            req.resume();
        });
        await using authwall = await start_authwall(app.port);
        const answer = await post_upload(authwall.port, UPLOAD_SIZE);
        assert.deepStrictEqual(answer, {status: 413, body: 'too big'});
    });

    it('hands every byte of the upload to an app that reads it whole', async function () {
        await using app = await start_app(function (req, res) {
            let size = 0;
            req.on('data', v => size += v.length);
            req.on('end', () => res.end(String(size)));
        });
        await using authwall = await start_authwall(app.port);
        const answer = await post_upload(authwall.port, UPLOAD_SIZE);
        assert.deepStrictEqual(answer, {status: 200, body: String(UPLOAD_SIZE)});
    });

});

// The app behind Authwall, answering with this handler on a free port.
async function start_app(handler)
{
    const server = http.createServer(handler);
    await promisify(v => server.listen(0, '127.0.0.1', v));
    return {
        port: server.address().port,
        [Symbol.asyncDispose]: async function () {
            server.closeAllConnections();
            await promisify(v => server.close(v));
        },
    };
}

// Authwall in front of the app on this port, its /upload/* public, once its
// health check answers; output() is what it has printed so far.
async function start_authwall(upstream_port)
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-early-'));
    const port = await find_free_port();
    const env = {
        AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`,
        AUTHWALL_LOGGER: 'stdout',
        AUTHWALL_SECRET: 'a'.repeat(32),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`,
        AUTHWALL_UPSTREAM_URL: `http://127.0.0.1:${upstream_port}`,
        AUTHWALL_PUBLIC_PATHS: '/upload/*',
        LISTEN: '127.0.0.1',
        PORT: String(port),
    };
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}});
    const chunks = [];
    child.stdout.on('data', v => chunks.push(v));
    child.stderr.on('data', v => chunks.push(v));
    const ended = new Promise(v => child.on('close', v));
    const out = {
        port,
        output: () => Buffer.concat(chunks).toString(),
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
        throw new Error(`Authwall did not start: ${out.output().slice(-600)}`);
    }
    return out;
}

// A POST of this many bytes to /upload/photo, sent whole: the answer's status
// and body, or a null status and the error that came instead.
function post_upload(port, size)
{
    return new Promise(function (resolve) {
        const headers = {'content-type': 'application/octet-stream', 'content-length': String(size)};
        const req = http.request({host: '127.0.0.1', port, method: 'POST', path: '/upload/photo', headers}, function (res) {
            const chunks = [];
            res.on('data', v => chunks.push(v));
            res.on('end', () => resolve({status: res.statusCode, body: Buffer.concat(chunks).toString()}));
        });
        req.on('error', e => resolve({status: null, body: e.code}));
        req.end(Buffer.alloc(size));
    });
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

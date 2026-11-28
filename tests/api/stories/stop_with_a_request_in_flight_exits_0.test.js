const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');

// See stop_with_a_request_in_flight_exits_0.md. A stop (SIGTERM, as docker
// stop sends) while a browser's request is in flight: the answer goes out, and
// Authwall exits 0, "[express_run] closed" its last line.
describe('Stop with a request in flight exits 0 | stories', function () {

    this.timeout(30000);

    let app;
    beforeEach(async function () {
        app = http.createServer(function (req, res) {
            setTimeout(() => res.end('answer'), 1500);
        });
        await promisify(v => app.listen(0, '127.0.0.1', v));
    });
    afterEach(async function () {
        await promisify(v => app.close(v));
    });

    it('answers and exits 0 on a keep-alive connection', async function () {
        const run = await stop_during_a_request(app.address().port, true);
        assert.strictEqual(run.status, 200);
        assert.strictEqual(run.code, 0, run.output.slice(-800));
        assert.ok(run.output.includes('[express_run] closed'), run.output.slice(-800));
        assert.ok(!run.output.includes('No ALS context'), run.output.slice(-800));
    });

    it('answers and exits 0 when the client asks Connection: close', async function () {
        const run = await stop_during_a_request(app.address().port, false);
        assert.strictEqual(run.status, 200);
        assert.strictEqual(run.code, 0, run.output.slice(-800));
        assert.ok(run.output.includes('[express_run] closed'), run.output.slice(-800));
    });

});

// Authwall in front of the app on this port, stopped 300 ms into a request
// to its public /pub/x: the answer's status, the exit code, and what it printed.
async function stop_during_a_request(upstream_port, keep_alive)
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-stop-'));
    const port = await find_free_port();
    const env = {
        AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`,
        AUTHWALL_LOGGER: 'stdout',
        AUTHWALL_SECRET: 'a'.repeat(32),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`,
        AUTHWALL_UPSTREAM_URL: `http://127.0.0.1:${upstream_port}`,
        AUTHWALL_PUBLIC_PATHS: '/pub/*',
        LISTEN: '127.0.0.1',
        PORT: String(port),
    };
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}});
    const chunks = [];
    child.stdout.on('data', v => chunks.push(v));
    child.stderr.on('data', v => chunks.push(v));
    const exited = new Promise(v => child.once('exit', v));
    try {
        await health_wait(`http://127.0.0.1:${port}/auth/health`);
        const agent = new http.Agent({keepAlive: keep_alive});
        const answer = get_status(port, '/pub/x', agent);
        await new Promise(v => setTimeout(v, 300));
        child.kill('SIGTERM');
        const status = await answer;
        agent.destroy();
        const code = await Promise.race([exited, new Promise(v => setTimeout(() => v('still running'), 12000))]);
        return {status, code, output: Buffer.concat(chunks).toString()};
    }
    finally {
        if (child.exitCode === null) {
            child.kill('SIGKILL');
        }
        await fs.rm(dir, {recursive: true, force: true});
    }
}

// The status of a GET, its body read whole.
function get_status(port, url_path, agent)
{
    return new Promise(function (resolve, reject) {
        const req = http.get({host: '127.0.0.1', port, path: url_path, agent}, function (res) {
            res.resume();
            res.on('end', () => resolve(res.statusCode));
        });
        req.on('error', reject);
    });
}

async function health_wait(url)
{
    for (let i = 0; i < 100; i++) {
        const response = await fetch(url).catch(() => null);
        if (response?.status === 200) {
            return;
        }
        await new Promise(v => setTimeout(v, 100));
    }
    throw new Error(`${url} did not answer 200`);
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

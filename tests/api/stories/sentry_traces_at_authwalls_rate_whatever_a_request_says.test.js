const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '../../..');
// The trace a request's `sentry-trace` header names, and the span it left
const TRACE = '771a43a4192642f0b136d5159a501700';
const SPAN = 'b7ad6b7169203331';
// What Mallory writes on a request to have it traced: each alone did it,
// whatever the rate
const SAMPLED_WORDS = {
    'the "sampled" flag': {'sentry-trace': `${TRACE}-${SPAN}-1`},
    'the number to hold against the rate': {'sentry-trace': `${TRACE}-${SPAN}`, baggage: 'sentry-sample_rand=0'},
};
// Trace headers no Sentry writes
const JUNK_HEADERS = [
    {'sentry-trace': '', baggage: ''},
    {'sentry-trace': '-1', baggage: ',,,=,=='},
    {'sentry-trace': `${TRACE}-${SPAN}1`, baggage: '%'},
    {'sentry-trace': `${TRACE}-${SPAN}-1`, baggage: 'k=v,'.repeat(1500)},
];

// See sentry_traces_at_authwalls_rate_whatever_a_request_says.md. Authwall
// runs as a process of its own, with tracing on, and the Sentry it reports
// to keeps every request it is told was traced.
describe('Sentry traces at Authwall\'s rate whatever a request says | stories', function () {

    let dir;
    let sentry;
    let app;

    beforeEach(async function () {
        dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-sentry-rate-'));
        sentry = await start_sentry();
        app = http.createServer((req, res) => res.end('the page'));
        await promisify(v => app.listen(0, '127.0.0.1', v));
    });

    afterEach(async function () {
        sentry.server.close();
        app.close();
        await fs.rm(dir, {recursive: true, force: true});
    });

    for (const [words, headers] of Object.entries(SAMPLED_WORDS)) {
        it(`traces none of Mallory's requests at one in a million, though each carries ${words}`, async function () {
            this.timeout(20000);
            const authwall = await start_authwall({sentry, app, dir, traces_sample_rate: '0.000001'});
            try {
                for (let i = 0; i < 5; ++i) {
                    const page = await fetch(`${authwall.url}/open/page`, {headers});
                    assert.strictEqual(page.status, 200);
                }
            }
            finally {
                // What was traced leaves for Sentry at the stop, at the latest
                await authwall.stop();
            }
            assert.deepStrictEqual(traced_pages_of(sentry), []);
        });
    }

    it('traces Mallory\'s request at rate 1, though it says "not sampled"', async function () {
        this.timeout(20000);
        const authwall = await start_authwall({sentry, app, dir, traces_sample_rate: '1'});
        try {
            const page = await fetch(`${authwall.url}/open/page`, {headers: {'sentry-trace': `${TRACE}-${SPAN}-0`}});
            assert.strictEqual(page.status, 200);
        }
        finally {
            await authwall.stop();
        }
        assert.deepStrictEqual(traced_pages_of(sentry).map(v => v.path), ['/open/page']);
    });

    it('keeps Authwall\'s part of Ann\'s page in the trace her browser began', async function () {
        this.timeout(20000);
        const authwall = await start_authwall({sentry, app, dir, traces_sample_rate: '1'});
        try {
            const page = await fetch(`${authwall.url}/open/page`, {headers: {'sentry-trace': `${TRACE}-${SPAN}-1`, baggage: `sentry-trace_id=${TRACE},sentry-public_key=shop`}});
            assert.strictEqual(page.status, 200);
        }
        finally {
            await authwall.stop();
        }
        assert.deepStrictEqual(traced_pages_of(sentry), [{path: '/open/page', trace: TRACE}]);
    });

    it('answers Mallory\'s requests whose trace headers are junk, and runs on', async function () {
        this.timeout(20000);
        const authwall = await start_authwall({sentry, app, dir, traces_sample_rate: '1'});
        try {
            for (const headers of JUNK_HEADERS) {
                const page = await fetch(`${authwall.url}/open/page`, {headers});
                assert.strictEqual(page.status, 200);
            }
        }
        finally {
            await authwall.stop();
        }
        // Stopped when told to: an error thrown where the headers are cut
        // ends the process by itself, with another code
        assert.strictEqual(await authwall.exited, 0);
    });

});

// The requests of the shop's page Sentry was told were traced; the
// requests that waited for Authwall to start are left out
function traced_pages_of(sentry)
{
    return sentry.traced.filter(v => v.path === '/open/page');
}

// A Sentry that keeps, of every request it is told was traced, the path
// and the trace. What Authwall sends comes gzipped once it is big.
async function start_sentry()
{
    const traced = [];
    const server = http.createServer(function (req, res) {
        const chunks = [];
        req.on('data', v => chunks.push(v));
        req.on('end', function () {
            const is_gzip = req.headers['content-encoding'] === 'gzip';
            const body = is_gzip ? zlib.gunzipSync(Buffer.concat(chunks)) : Buffer.concat(chunks);
            traced.push(...traced_requests_from_envelope(body.toString()));
            res.end('{}');
        });
    });
    await promisify(v => server.listen(0, '127.0.0.1', v));
    return {server, traced};
}

// The requests an envelope says were traced, of each its path and its
// trace. An envelope is its own header, a line, then for each item its
// header and its payload, a line each; the spans of a traced request
// come as one item, and the span that stands for the request itself is
// marked as the segment.
function traced_requests_from_envelope(text)
{
    const out = [];
    const lines = text.split('\n').filter(Boolean);
    for (let i = 1; i + 1 < lines.length; i += 2) {
        if (JSON.parse(lines[i]).type !== 'span') {
            continue;
        }
        for (const span of JSON.parse(lines[i + 1]).items) {
            if (span.is_segment) {
                out.push({path: span.attributes['url.path']?.value, trace: span.trace_id});
            }
        }
    }
    return out;
}

// Authwall with Sentry at `sentry`, tracing at `traces_sample_rate`, and
// the app behind at `app`, `/open/*` public
async function start_authwall({sentry, app, dir, traces_sample_rate})
{
    const port = await find_free_port();
    const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`, AUTHWALL_UPSTREAM_URL: `http://127.0.0.1:${app.address().port}`, AUTHWALL_PUBLIC_PATHS: '/open/*',
        AUTHWALL_SENTRY_DSN: `http://key@127.0.0.1:${sentry.server.address().port}/1`, AUTHWALL_SENTRY_TRACES_SAMPLE_RATE: traces_sample_rate};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: 'ignore'});
    const exited = new Promise(v => child.once('exit', v));
    const url = `http://127.0.0.1:${port}`;
    await health_wait(`${url}/auth/health`);
    return {url, exited, stop: () => (child.kill('SIGTERM'), exited)};
}

async function health_wait(url)
{
    for (let i = 0; i < 100; ++i) {
        const response = await fetch(url).catch(() => null);
        if (response?.status === 200) {
            return;
        }
        await new Promise(v => setTimeout(v, 100));
    }
    throw new Error('Authwall did not start');
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

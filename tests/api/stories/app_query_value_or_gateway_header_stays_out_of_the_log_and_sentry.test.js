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
// A made-up word for each place a request carries a secret of the app's
const SECRETS = {
    'the api_key of the query': 'Winter-query-api-key',
    'the signature of the query': 'Winter-query-signature',
    'the query with no name': 'Winter-query-no-name',
    'the sid of the Referer': 'Winter-referer-sid',
    'the token in X-Original-URI': 'Winter-original-uri',
    'the token in X-Forwarded-Uri': 'Winter-forwarded-uri',
    'X-Api-Key': 'Winter-x-api-key',
    'the api_key a return carries': 'Winter-return-api-key',
};
const FILTERED = '%5BFiltered%5D';

// See app_query_value_or_gateway_header_stays_out_of_the_log_and_sentry.md.
// Authwall runs as a process of its own, its log on stdout, with a Sentry
// that keeps all it is sent; the app behind does not answer, so each page
// of it is an error told to Sentry.
describe('An app\'s query value or a gateway\'s header stays out of the log and Sentry | stories', function () {

    let dir;
    let sentry;

    beforeEach(async function () {
        dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-app-secrets-'));
        sentry = await start_sentry();
    });

    afterEach(async function () {
        sentry.server.close();
        await fs.rm(dir, {recursive: true, force: true});
    });

    it('writes the names of the app\'s parameters into Ben\'s log, and none of their values', async function () {
        this.timeout(20000);
        const authwall = await start_authwall(sentry, dir);
        await anns_requests(authwall.url);
        await authwall.stop();
        const log = authwall.log();

        assert.deepStrictEqual(secrets_in(log), []);
        const begun = log.split('\n').filter(v => v.includes('[req_begin]') && v.includes('/open/'));
        assert.strictEqual(begun.length, 2);
        assert.ok(begun[0].includes(` GET "/open/report?api_key=${FILTERED}&signature=${FILTERED}&page=${FILTERED}" `));
        assert.ok(begun[0].includes(`"referer":"${authwall.url}/open/list?sid=${FILTERED}"`));
        assert.ok(begun[1].includes(` GET "/open/unsubscribe?${FILTERED}=" `));
    });

    it('tells Ben\'s Sentry of the page that failed and of every request, with none of them', async function () {
        this.timeout(20000);
        const authwall = await start_authwall(sentry, dir);
        await anns_requests(authwall.url);
        await events_wait(sentry, 1);
        await authwall.stop();

        assert.deepStrictEqual(secrets_in(JSON.stringify(sentry.items)), []);
        // The second failure reads as the first again, and the SDK tells
        // of such an error once
        const events = sentry.items.filter(v => v.type === 'event').map(v => v.payload.request);
        assert.deepStrictEqual(events.map(v => v.url), [`${authwall.url}/open/report?api_key=${FILTERED}&signature=${FILTERED}&page=${FILTERED}`]);
        // Of the request's headers, the ones the request log writes
        assert.deepStrictEqual(Object.keys(events[0].headers).sort(), ['host', 'referer', 'user-agent']);
        const spans = sentry.items.filter(v => v.type === 'span').flatMap(v => v.payload.items);
        const pages = spans.filter(v => v.is_segment).map(v => v.attributes['url.full']?.value).filter(v => v.includes('/open/'));
        assert.deepStrictEqual(pages.sort(), [
            `${authwall.url}/open/report?api_key=${FILTERED}&signature=${FILTERED}&page=${FILTERED}`,
            `${authwall.url}/open/unsubscribe?${FILTERED}=`,
        ]);
        const span_headers = spans.flatMap(v => Object.keys(v.attributes)).filter(v => v.startsWith('http.request.header.'));
        assert.deepStrictEqual([...new Set(span_headers)].sort(), ['http.request.header.host', 'http.request.header.referer', 'http.request.header.user-agent']);
    });

    it('still shows Ben where a sign-in leads back, and a provider\'s reason', async function () {
        this.timeout(20000);
        const authwall = await start_authwall(sentry, dir);
        await fetch(`${authwall.url}/auth/sign-in?return=${encodeURIComponent(`/open/report?api_key=${SECRETS['the api_key a return carries']}`)}`);
        await fetch(`${authwall.url}/auth/google/callback?error=access_denied&state=login_otk27`);
        await authwall.stop();
        const log = authwall.log();

        assert.deepStrictEqual(secrets_in(log), []);
        assert.ok(log.includes(` GET "/auth/sign-in?return=%2Fopen%2Freport%3Fapi_key%3D%255BFiltered%255D" `));
        assert.ok(log.includes(` GET "/auth/google/callback?error=access_denied&state=${FILTERED}" `));
    });

});

// Ann's page of the app, reached through a gateway that repeats the
// address it saw, and the unsubscribe link of a mail of the app's, whose
// whole query is its token
async function anns_requests(url)
{
    const headers = {
        referer: `${url}/open/list?sid=${SECRETS['the sid of the Referer']}`,
        'x-original-uri': `/open/report?token=${SECRETS['the token in X-Original-URI']}`,
        'x-forwarded-uri': `/open/report?token=${SECRETS['the token in X-Forwarded-Uri']}`,
        'x-api-key': SECRETS['X-Api-Key'],
    };
    const report = await fetch(`${url}/open/report?api_key=${SECRETS['the api_key of the query']}&signature=${SECRETS['the signature of the query']}&page=2`, {headers});
    assert.strictEqual(report.status, 502);
    const unsubscribe = await fetch(`${url}/open/unsubscribe?${SECRETS['the query with no name']}`);
    assert.strictEqual(unsubscribe.status, 502);
}

// The names of the secrets `text` holds
function secrets_in(text)
{
    return Object.keys(SECRETS).filter(v => text.includes(SECRETS[v]));
}

// A Sentry that keeps every item it is sent, with its type. An envelope
// is its own header, a line, then for each item its header and its
// payload, a line each; what Authwall sends comes gzipped once it is big.
async function start_sentry()
{
    const items = [];
    const server = http.createServer(function (req, res) {
        const chunks = [];
        req.on('data', v => chunks.push(v));
        req.on('end', function () {
            const is_gzip = req.headers['content-encoding'] === 'gzip';
            const body = is_gzip ? zlib.gunzipSync(Buffer.concat(chunks)) : Buffer.concat(chunks);
            const lines = body.toString().split('\n').filter(Boolean);
            for (let i = 1; i + 1 < lines.length; i += 2) {
                items.push({type: JSON.parse(lines[i]).type, payload: JSON.parse(lines[i + 1])});
            }
            res.end('{}');
        });
    });
    await promisify(v => server.listen(0, '127.0.0.1', v));
    return {server, items};
}

// Until `sentry` holds `count` events, or 5s pass
async function events_wait(sentry, count)
{
    for (let i = 0; i < 50 && sentry.items.filter(v => v.type === 'event').length < count; ++i) {
        await new Promise(v => setTimeout(v, 100));
    }
}

// Authwall with Sentry at `sentry`, every request traced, `/open/*`
// public, the app behind at a port nothing listens on. `log` gives what
// it wrote, whole once `stop` has ended it.
async function start_authwall(sentry, dir)
{
    const port = await find_free_port();
    const env = {AUTHWALL_DB: `sqlite://${path.join(dir, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port),
        AUTHWALL_PUBLIC_URL: `http://127.0.0.1:${port}`, AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:9', AUTHWALL_PUBLIC_PATHS: '/open/*',
        AUTHWALL_SENTRY_DSN: `http://key@127.0.0.1:${sentry.server.address().port}/1`, AUTHWALL_SENTRY_TRACES_SAMPLE_RATE: '1'};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const child = child_process.spawn(process.execPath, ['src/index.js'], {cwd: ROOT, env: {...clean_env, ...env}, stdio: ['ignore', 'pipe', 'pipe']});
    const chunks = [];
    child.stdout.on('data', v => chunks.push(v));
    child.stderr.on('data', v => chunks.push(v));
    const closed = new Promise(v => child.once('close', v));
    const url = `http://127.0.0.1:${port}`;
    await health_wait(`${url}/auth/health`);
    return {url, stop: () => (child.kill('SIGTERM'), closed), log: () => Buffer.concat(chunks).toString()};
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

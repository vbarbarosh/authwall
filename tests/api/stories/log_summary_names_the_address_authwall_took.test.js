const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const fs = require('fs/promises');
const log_summary_from_requests = require('../../../src/helpers/render/log_summary_from_requests');
const log_summary_requests_load = require('../../../src/helpers/render/log_summary_requests_load');
const os = require('os');
const path = require('path');

// See log_summary_names_the_address_authwall_took.md. The test's client
// stands for the proxy in front of Authwall, at 127.0.0.1: the addresses it
// sends in X-Forwarded-For are the ones a client wrote and the one the proxy
// added last. Ben's bin/log-summary reads the day's log file; the lines are
// written to one as the daily logger writes them.
describe('Log summary names the address Authwall took | stories', function () {

    it('files a request under the address the proxy saw, not the one the client wrote first', async function () {
        await get('/auth/health', {'X-Forwarded-For': '203.0.113.66, 198.51.100.7'});
        await get('/auth/health', {'X-Forwarded-For': '192.0.2.1, 198.51.100.7'});
        assert.deepStrictEqual(await summary_rows_from_logs(this.written_logs), [{ip: '198.51.100.7', status: '200', request: 'GET /auth/health', counter: 2}]);
    });

    it('files a request with only X-Real-IP under the address it came from', async function () {
        await get('/auth/health', {'X-Real-IP': '203.0.113.66'});
        assert.deepStrictEqual(await summary_rows_from_logs(this.written_logs), [{ip: '127.0.0.1', status: '200', request: 'GET /auth/health', counter: 1}]);
    });

    describe('with AUTHWALL_TRUST_PROXY=none', function () {

        beforeEach(function () {
            config.trust_proxy = false;
        });

        it('files a request under the address it came from, whatever it forwards', async function () {
            await get('/auth/health', {'X-Forwarded-For': '203.0.113.66'});
            assert.deepStrictEqual(await summary_rows_from_logs(this.written_logs), [{ip: '127.0.0.1', status: '200', request: 'GET /auth/health', counter: 1}]);
        });

    });

    describe('with AUTHWALL_TRUST_PROXY=hops/2', function () {

        beforeEach(function () {
            config.trust_proxy = 2;
        });

        it('files a request under the address the first of the two proxies saw', async function () {
            await get('/auth/health', {'X-Forwarded-For': '203.0.113.66, 198.51.100.7, 10.0.0.2'});
            assert.deepStrictEqual(await summary_rows_from_logs(this.written_logs), [{ip: '198.51.100.7', status: '200', request: 'GET /auth/health', counter: 1}]);
        });

    });

    it('files a line written before the client was logged under the address it came from', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'app-2026-12-01.log');
        await fs.writeFile(file, [
            '[2026-12-01T10:00:00.000Z][req_old][+0.0001s][req_begin] GET "/auth/health" "[ip=127.0.0.1][forwarded=203.0.113.66][country=n/a][ua=n/a]" {"host":"127.0.0.1","x-forwarded-for":"203.0.113.66","x-real-ip":"203.0.113.67"}',
            '[2026-12-01T10:00:00.001Z][req_old][+0.0010s][res_close] 200 "OK" pending=0',
            '',
        ].join('\n'));
        const rows = log_summary_from_requests(log_summary_requests_load({file})).rows;
        assert.deepStrictEqual(rows.map(v => v.ip), ['127.0.0.1']);
    });

});

function get(url, headers)
{
    return axios.get(url, {baseURL: config.public_url, headers});
}

// The summary's rows of the requests logged so far, from a day file
async function summary_rows_from_logs(written_logs)
{
    await using dir = await make_temp_dir();
    const file = path.join(dir.path, 'app-2026-12-01.log');
    await fs.writeFile(file, written_logs.map(v => `[${new Date().toJSON()}]${v}\n`).join(''));
    return log_summary_from_requests(log_summary_requests_load({file})).rows.map(v => ({ip: v.ip, status: v.status, request: v.request, counter: v.counter}));
}

async function make_temp_dir()
{
    const dir_path = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-log-summary-'));
    return {path: dir_path, [Symbol.asyncDispose]: () => fs.rm(dir_path, {recursive: true, force: true})};
}

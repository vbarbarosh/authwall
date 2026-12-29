const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {load_log_summary_requests, render_log_summary, summarize_log_requests} = require('./render_log_summary');

describe('render_log_summary', function () {

    it('renders a day of 200,000 paths tried once each, a line for each', function () {
        this.timeout(20000);
        const requests = [];
        for (let i = 1; i <= 200000; ++i) {
            requests.push({ip: '198.51.100.7', ua: '-', status: '404', request: `GET /scan-${i}`});
        }
        const lines = render_log_summary(summarize_log_requests(requests), {file: 'app-2026-05-09.log'});

        assert.deepStrictEqual(lines.slice(0, 5), [
            'Authwall log summary',
            'Log file: app-2026-05-09.log',
            'Requests: 200000',
            'IP            Status  METHOD path       Counter',
            '------------  ------  ----------------  -------',
        ]);
        assert.strictEqual(lines.filter(v => /^198\.51\.100\.7  404     GET \/scan-\d+ +1$/.test(v)).length, 200000);
    });

});

// A request writes a line as it begins and one as it ends, each to the file of
// its own day.
describe('load_log_summary_requests', function () {

    for (const [title, begun_at, elapsed, ended_at] of [
        ['a request that runs over midnight', '2026-12-01T23:59:59.990Z', '0.0200', '2026-12-02T00:00:00.010Z'],
        ['one begun in the last millisecond of the day', '2026-12-01T23:59:59.999Z', '0.0010', '2026-12-02T00:00:00.001Z'],
        ['a download of thirty hours', '2026-11-30T20:00:00.000Z', '108000.0000', '2026-12-02T02:00:00.000Z'],
    ]) {
        it(`counts ${title} once, on the day it ended`, function () {
            using dir = make_logs_dir([
                ...make_request_lines('req_whole', '2026-12-01T12:00:00.000Z', '0.0010', '2026-12-01T12:00:00.001Z'),
                ...make_request_lines('req_over', begun_at, elapsed, ended_at),
            ]);
            assert.deepStrictEqual(requests_count_by_day(dir.path), {'2026-11-30': 0, '2026-12-01': 1, '2026-12-02': 1});
        });
    }

    it('leaves out a request whose first day has no file left', function () {
        using dir = make_logs_dir(make_request_lines('req_over', '2026-12-01T23:59:59.990Z', '0.0200', '2026-12-02T00:00:00.010Z'));
        fs.rmSync(path.join(dir.path, 'app-2026-12-01.log'));
        assert.deepStrictEqual(load_log_summary_requests({file: path.join(dir.path, 'app-2026-12-02.log')}), []);
    });

    it('finds nothing in a log whose lines have no time', function () {
        using dir = make_logs_dir([]);
        const file = path.join(dir.path, 'stdout.log');
        fs.writeFileSync(file, '[req_over][+0.0200s][res_close] 200 "OK" pending=0\n');
        assert.deepStrictEqual(load_log_summary_requests({file}), []);
    });

});

function make_request_lines(uid, begun_at, elapsed, ended_at)
{
    return [
        `[${begun_at}][${uid}][+0.0001s][req_begin] GET "/auth/health" "[client=203.0.113.7][ip=127.0.0.1][country=n/a][ua=n/a]" {"host":"127.0.0.1"}`,
        `[${ended_at}][${uid}][+${elapsed}s][res_close] 200 "OK" pending=0`,
    ];
}

// A folder of day files, three days of them, each line in the file of its day.
function make_logs_dir(lines)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'authwall-day-logs-'));
    for (const day of ['2026-11-30', '2026-12-01', '2026-12-02']) {
        fs.writeFileSync(path.join(dir, `app-${day}.log`), lines.filter(v => v.startsWith(`[${day}T`)).map(v => `${v}\n`).join(''));
    }
    return {path: dir, [Symbol.dispose]: () => fs.rmSync(dir, {recursive: true, force: true})};
}

function requests_count_by_day(dir)
{
    const files = fs.readdirSync(dir).sort();
    return Object.fromEntries(files.map(v => [v.slice(4, 14), load_log_summary_requests({file: path.join(dir, v)}).length]));
}

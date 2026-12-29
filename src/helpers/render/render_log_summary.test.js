const assert = require('assert');
const log_summary_from_requests = require('./log_summary_from_requests');
const render_log_summary = require('./render_log_summary');

describe('render_log_summary', function () {

    it('renders a day of 200,000 paths tried once each, a line for each', function () {
        this.timeout(20000);
        const requests = [];
        for (let i = 1; i <= 200000; ++i) {
            requests.push({ip: '198.51.100.7', ua: '-', status: '404', request: `GET /scan-${i}`});
        }
        const lines = render_log_summary(log_summary_from_requests(requests), {file: 'app-2026-05-09.log'});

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

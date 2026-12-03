const assert = require('assert');
const child_process = require('child_process');
const path = require('path');

describe('format_date_pretty_24', function () {

    it('writes the time in UTC and says so, whatever the server\'s zone', function () {
        const file = path.join(__dirname, 'format_date_pretty_24.js');
        const script = `process.stdout.write(require(${JSON.stringify(file)})('2026-11-28T05:53:00Z'))`;
        const actual = ['UTC', 'America/New_York', 'Asia/Tokyo'].map(function (tz) {
            return child_process.execFileSync(process.execPath, ['-e', script], {env: {...process.env, TZ: tz}}).toString();
        });
        assert.deepStrictEqual(actual, ['Nov 28, 2026 · 05:53 UTC', 'Nov 28, 2026 · 05:53 UTC', 'Nov 28, 2026 · 05:53 UTC']);
    });

});

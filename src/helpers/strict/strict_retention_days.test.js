const assert = require('assert');
const strict_retention_days = require('./strict_retention_days');

describe('strict_retention_days', function () {

    const check = strict_retention_days('retention.history_days of config/settings.yaml');

    it('leaves an unset value to the default', function () {
        for (const value of [undefined, null, '']) {
            assert.strictEqual(check(value), undefined, JSON.stringify(value));
        }
    });

    it('takes a whole number of days, 0 for forever', function () {
        assert.strictEqual(check(0), 0);
        assert.strictEqual(check(365), 365);
        assert.strictEqual(check('30'), 30);
        assert.strictEqual(check(' 7 '), 7);
        assert.strictEqual(check('1000000000'), 1000000000);
    });

    it('refuses anything else, naming the setting and what to write', function () {
        for (const value of [0.5, '0.5', 'abc', -1, '-1', '30 days', ' ', true, Infinity, NaN]) {
            assert.throws(() => check(value), {message: `retention.history_days of config/settings.yaml must be a whole number of days, 0 to keep them forever, got ${JSON.stringify(value)}`}, String(value));
        }
    });

});

const assert = require('assert');
const strict_rate_limiting = require('./strict_rate_limiting');

describe('strict_rate_limiting', function () {

    const check = strict_rate_limiting('AUTHWALL_RATE_LIMITING');

    it('leaves an unset value to the default, on', function () {
        for (const value of [undefined, null, '']) {
            assert.strictEqual(check(value), undefined, JSON.stringify(value));
        }
    });

    it('takes 0 alone for off, and the words for on, as it took them', function () {
        assert.strictEqual(check('0'), 0);
        for (const value of ['1', 'yes', 'true', 'on', 'y', ' On ', 'TRUE']) {
            assert.strictEqual(check(value), 1, value);
        }
    });

    it('refuses the words for off, and anything else, saying what to write', function () {
        for (const value of ['off', 'false', 'no', 'n', 'Off', ' 0', '0 ', '00', 'disabled', '2', ' ']) {
            assert.throws(() => check(value), {message: `AUTHWALL_RATE_LIMITING: write 0 to turn rate limiting off, or leave it unset; got ${JSON.stringify(value)}`}, value);
        }
    });

});

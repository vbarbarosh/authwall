const assert = require('assert');
const strict_sentry_dsn = require('./strict_sentry_dsn');
const {makeDsn} = require('@sentry/core');

describe('strict_sentry_dsn', function () {

    const check = strict_sentry_dsn('AUTHWALL_SENTRY_DSN');

    it('leaves an unset value to Sentry off', function () {
        for (const value of [undefined, null, '']) {
            assert.strictEqual(check(value), undefined, JSON.stringify(value));
        }
    });

    it('takes what the Sentry SDK takes, trimmed, and refuses what it turns down', function () {
        const values = [
            'https://key@o1.ingest.sentry.io/1', 'http://key@127.0.0.1:9000/42', 'https://key:pass@sentry.myapp.test/path/to/7', 'https://key@[::1]:9000/3', 'https://key@host/12abc', 'https://k_1@host-a.b/0',
            'notadsn', 'https://o1.ingest.sentry.io/1', 'ftp://key@host/1', 'https://key@host/project', 'https://key@host/', 'https://key@host/1/', 'https://key@host', '//key@host/1', 'https://key@host:port/1', 'https://k-y@host/1', ' ',
        ];
        const console_error = console.error;
        console.error = function () {};
        try {
            for (const value of values) {
                const taken = Boolean(makeDsn(value));
                assert.strictEqual(is_accepted(() => check(value)), (taken && Boolean(value.trim())), value);
                if (taken) {
                    assert.strictEqual(check(` ${value} `), value);
                }
            }
        }
        finally {
            console.error = console_error;
        }
    });

    it('names the variable and never the value, which carries the project\'s key', function () {
        assert.throws(() => check('https://S3CRET@host/project'), function (error) {
            assert.ok(error.message.startsWith('AUTHWALL_SENTRY_DSN must be a Sentry DSN, as https://<key>@o1.ingest.sentry.io/<project number>,'), error.message);
            assert.ok(!error.message.includes('S3CRET'), error.message);
            return true;
        });
    });

});

function is_accepted(fn)
{
    try {
        fn();
        return true;
    }
    catch (error) {
        return false;
    }
}

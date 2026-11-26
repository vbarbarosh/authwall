const assert = require('assert');
const strict_http_url = require('./strict_http_url');

describe('strict_http_url', function () {

    const check_upstream_url = strict_http_url('AUTHWALL_UPSTREAM_URL', 'http://127.0.0.1:8080');

    it('leaves an unset value to the default', function () {
        assert.strictEqual(check_upstream_url(undefined), undefined);
        assert.strictEqual(check_upstream_url(null), undefined);
        assert.strictEqual(check_upstream_url(''), undefined);
    });

    it('takes an http:// or https:// URL as written, trimmed', function () {
        assert.strictEqual(check_upstream_url('http://127.0.0.1:8080'), 'http://127.0.0.1:8080');
        assert.strictEqual(check_upstream_url(' https://internal-service:8080 '), 'https://internal-service:8080');
        assert.strictEqual(check_upstream_url('http://[::1]:8080/app'), 'http://[::1]:8080/app');
    });

    it('refuses anything else, naming the variable and the form expected', function () {
        const message = /^Error: AUTHWALL_UPSTREAM_URL must be an http:\/\/ or https:\/\/ URL, such as http:\/\/127\.0\.0\.1:8080$/;
        for (const value of ['not a url', '127.0.0.1:8080', 'internal-service', 'http//internal:8080', 'ftp://internal', 'javascript:alert(1)', 'http://']) {
            assert.throws(() => check_upstream_url(value), message, value);
        }
    });

    it('never prints the value, which may hold a password', function () {
        assert.throws(() => check_upstream_url('http//ann:S3CRET@internal:8080'), function (error) {
            return !error.message.includes('S3CRET');
        });
    });

});

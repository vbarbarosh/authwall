const assert = require('assert');
const parse_public_url = require('./parse_public_url');

describe('parse_public_url', function () {

    it('leaves an unset value to the default', function () {
        assert.strictEqual(parse_public_url(undefined), undefined);
        assert.strictEqual(parse_public_url(''), undefined);
    });

    it('takes an http:// or https:// URL', function () {
        assert.strictEqual(parse_public_url('https://auth.example.com'), 'https://auth.example.com');
        assert.strictEqual(parse_public_url('http://127.0.0.1:3000'), 'http://127.0.0.1:3000');
        assert.strictEqual(parse_public_url('https://example.com/sso'), 'https://example.com/sso');
    });

    it('drops a trailing slash, which would double the slash of every link', function () {
        assert.strictEqual(parse_public_url('https://auth.example.com/'), 'https://auth.example.com');
        assert.strictEqual(parse_public_url('https://auth.example.com//'), 'https://auth.example.com');
        assert.strictEqual(parse_public_url('https://example.com/sso/'), 'https://example.com/sso');
    });

    it('lowercases the scheme and the host', function () {
        assert.strictEqual(parse_public_url('HTTPS://Auth.Example.com'), 'https://auth.example.com');
    });

    it('refuses a value that is not an http:// or https:// URL', function () {
        const message = /^Error: AUTHWALL_PUBLIC_URL must be an http:\/\/ or https:\/\/ URL, such as https:\/\/auth\.example\.com$/;
        for (const value of ['not a url', 'auth.example.com', 'ftp://auth.example.com']) {
            assert.throws(() => parse_public_url(value), message, value);
        }
    });

    it('refuses a user or a password, which would land inside every link', function () {
        const message = /^Error: AUTHWALL_PUBLIC_URL must have no user and no password, such as https:\/\/auth\.example\.com$/;
        for (const value of ['https://ann:S3CRET@auth.example.com', 'https://ann@auth.example.com']) {
            assert.throws(() => parse_public_url(value), message, value);
        }
    });

    it('refuses a query or a fragment, which would land inside every link', function () {
        const message = /^Error: AUTHWALL_PUBLIC_URL must have no query and no fragment, such as https:\/\/auth\.example\.com$/;
        for (const value of ['https://auth.example.com/?ref=mail', 'https://auth.example.com?', 'https://auth.example.com/#top']) {
            assert.throws(() => parse_public_url(value), message, value);
        }
    });

});

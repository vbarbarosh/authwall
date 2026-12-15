const assert = require('assert');
const path = require('path');
const strict_cookie_domain = require('./strict_cookie_domain');

// The cookie module the session cookie is written with
const cookie = require(require.resolve('cookie', {paths: [path.dirname(require.resolve('express-session'))]}));

describe('strict_cookie_domain', function () {

    const check = strict_cookie_domain('AUTHWALL_COOKIE_DOMAIN');

    it('leaves an unset value, or whitespace alone, to the host of each answer', function () {
        for (const value of [undefined, null, '', ' ']) {
            assert.strictEqual(check(value), undefined, JSON.stringify(value));
        }
    });

    it('takes what the session cookie takes, trimmed, and refuses what it refuses', function () {
        const values = [
            'myapp.test', '.myapp.test', 'MyApp.Test', 'a.b.c.myapp.test', 'localhost', '127.0.0.1', 'xn--80ak6aa92e.test', 'a-b.test', `${'a'.repeat(63)}.test`,
            'myapp.test:3000', 'https://myapp.test', 'myapp.test/app', 'my app.test', 'my_app.test', '-myapp.test', 'myapp-.test', 'myapp..test', '..myapp.test', 'myapp.test.', '[::1]', `${'a'.repeat(64)}.test`, 'ü.test', '*.myapp.test',
        ];
        for (const value of values) {
            const taken = is_accepted(() => cookie.serialize('authwall.sid', 'v', {domain: value}));
            assert.strictEqual(is_accepted(() => check(value)), taken, value);
            assert.strictEqual(is_accepted(() => check(` ${value} `)), taken, value);
            if (taken) {
                assert.strictEqual(check(` ${value} `), value);
            }
        }
    });

    it('names the variable and what to write', function () {
        assert.throws(() => check('example.com:3000'), {message: 'AUTHWALL_COOKIE_DOMAIN must be a domain name, as myapp.test or .myapp.test, with no scheme, port or path, got "example.com:3000"'});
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

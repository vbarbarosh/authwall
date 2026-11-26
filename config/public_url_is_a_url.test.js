const assert = require('assert');
const make_config = require('./make_config');

// Every invalid config value refuses to start with a named error (the secret length,
// the cookie SameSite, the trust proxy, the flows, the mailer, ...). AUTHWALL_PUBLIC_URL
// is a URL string used by new URL() in form_action(), allowed_return_url() and the CSP;
// a value that is not a URL is not caught here, so the server starts and every /auth page
// then throws "Invalid URL" and returns 500. It should refuse at start, like the others.
describe('make_config AUTHWALL_PUBLIC_URL', function () {

    it('refuses a value that is not a URL', function () {
        assert.throws(function () {
            make_config({
                AUTHWALL_SECRET: '12345678901234567890123456789012',
                AUTHWALL_PUBLIC_URL: 'not a url',
                AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
                AUTHWALL_FLOWS: 'username',
            });
        }, /AUTHWALL_PUBLIC_URL/);
    });

    it('accepts a valid URL', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_PUBLIC_URL: 'https://app.example.com',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            AUTHWALL_FLOWS: 'username',
        });
        assert.strictEqual(config.public_url, 'https://app.example.com');
    });

});

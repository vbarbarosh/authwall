const assert = require('assert');
const strict_link_url = require('./strict_link_url');

describe('strict_link_url', function () {

    const check_redirect_url = strict_link_url('AUTHWALL_GOOGLE_REDIRECT_URL', 'https://auth.example.com/auth/google/callback');

    it('takes an http:// or https:// URL as written, an unset value to the default', function () {
        assert.strictEqual(check_redirect_url(' https://auth.example.com/auth/google/callback '), 'https://auth.example.com/auth/google/callback');
        assert.strictEqual(check_redirect_url(''), undefined);
    });

    it('refuses a user or a password, never printing them', function () {
        for (const value of ['https://ann:S3CRET@auth.example.com/auth/google/callback', 'https://ann@auth.example.com/', 'https://:S3CRET@auth.example.com/']) {
            assert.throws(() => check_redirect_url(value), function (error) {
                return (error.message === 'AUTHWALL_GOOGLE_REDIRECT_URL must have no user and no password, such as https://auth.example.com/auth/google/callback') && !error.message.includes('S3CRET');
            }, value);
        }
    });

});

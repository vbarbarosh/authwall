const allowed_return_url = require('./allowed_return_url');
const assert = require('assert');
const config = require('../../config');

describe('allowed_return_url', function () {

    let public_url = null;

    beforeEach(function () {
        public_url = config.public_url;
        config.public_url = 'https://corp.test';
    });

    afterEach(function () {
        config.public_url = public_url;
    });

    for (const value of ['/reports', '/reports?year=2026#q3', '/%09/evil.test', '/..//evil.test', 'https://corp.test/a', 'https://wiki.corp.test/page']) {
        it(`keeps ${JSON.stringify(value)} as given`, function () {
            assert.strictEqual(allowed_return_url(value), value);
        });
    }

    // A browser drops tabs and line breaks before it reads a URL, so each of
    // these is //evil.test to it (AW-113).
    for (const value of ['/\t/evil.test', '/\n/evil.test', '/\r/evil.test', '/\t\t/evil.test', '/x\u0000', '//evil.test', '/\\evil.test', 'https://evil.test/', 'https://corp.test.evil.test/', null]) {
        it(`refuses ${JSON.stringify(value)}`, function () {
            assert.strictEqual(allowed_return_url(value), null);
        });
    }

    describe('under a cookie domain (AW-155)', function () {

        let domain = null;

        beforeEach(function () {
            domain = config.cookie.domain;
            config.public_url = 'https://apps.mydomain.test';
            config.cookie.domain = '.MyDomain.test';
        });

        afterEach(function () {
            config.cookie.domain = domain;
        });

        for (const value of ['https://notes.mydomain.test/page?a=1', 'https://notes.mydomain.test:8443/page', 'https://mydomain.test/', 'https://a.b.mydomain.test/x', 'https://apps.mydomain.test/a']) {
            it(`keeps ${JSON.stringify(value)}, a host the session cookie reaches`, function () {
                assert.strictEqual(allowed_return_url(value), value);
            });
        }

        for (const value of ['http://notes.mydomain.test/page', 'https://evil.test/', 'https://mydomain.test.evil.test/', 'https://evilmydomain.test/', 'https://notes.mydomain.test./page']) {
            it(`refuses ${JSON.stringify(value)}`, function () {
                assert.strictEqual(allowed_return_url(value), null);
            });
        }

        it('refuses a sibling host without a cookie domain', function () {
            config.cookie.domain = null;
            assert.strictEqual(allowed_return_url('https://notes.mydomain.test/page'), null);
        });

    });

});

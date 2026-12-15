const assert = require('assert');
const config = require('../../config');
const return_url_from_request = require('./return_url_from_request');

describe('return_url_from_request', function () {

    let public_url = null;
    let domain = null;

    beforeEach(function () {
        public_url = config.public_url;
        domain = config.cookie.domain;
        config.public_url = 'https://apps.mydomain.test';
        config.cookie.domain = 'mydomain.test';
    });

    afterEach(function () {
        config.public_url = public_url;
        config.cookie.domain = domain;
    });

    function request_of(host, value) {
        return {host, query: {return: value}};
    }

    const CASES = [
        ['notes.mydomain.test', '/page?a=1', 'https://notes.mydomain.test/page?a=1'],
        ['notes.mydomain.test:3000', '/page', 'https://notes.mydomain.test:3000/page'],
        ['NOTES.mydomain.test', '/page', 'https://notes.mydomain.test/page'],
        ['notes.mydomain.test', '/..//evil.test/x', 'https://notes.mydomain.test//evil.test/x'],
        ['notes.mydomain.test', 'https://wiki.mydomain.test/x', 'https://wiki.mydomain.test/x'],
        ['apps.mydomain.test', '/page', '/page'],
        ['notes.mydomain.test', 'https://evil.test/x', null],
        ['notes.mydomain.test', '//evil.test/x', null],
        ['notes.mydomain.test', undefined, null],
    ];
    for (const [host, value, expected] of CASES) {
        it(`takes ${JSON.stringify(value)} asked on ${host} for ${JSON.stringify(expected)}`, function () {
            assert.strictEqual(return_url_from_request(request_of(host, value)), expected);
        });
    }

    // A Host a client wrote: the path stays a path, which lands on the
    // public URL's host, as before.
    for (const host of ['evil.test', 'evil.test:3000', 'mydomain.test.evil.test', 'evil.test@notes.mydomain.test', 'not a host', '', undefined]) {
        it(`keeps the path asked on ${JSON.stringify(host)}`, function () {
            assert.strictEqual(return_url_from_request(request_of(host, '/page')), '/page');
        });
    }

    it('keeps the path without a cookie domain', function () {
        config.cookie.domain = null;
        assert.strictEqual(return_url_from_request(request_of('notes.mydomain.test', '/page')), '/page');
    });

});

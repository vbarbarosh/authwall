const assert = require('assert');
const config = require('../../config');
const is_origin_of_host_under_cookie_domain = require('./is_origin_of_host_under_cookie_domain');

describe('is_origin_of_host_under_cookie_domain', function () {

    let public_url = null;
    let domain = null;

    beforeEach(function () {
        public_url = config.public_url;
        domain = config.cookie.domain;
        config.public_url = 'https://apps.myapp.test';
        config.cookie.domain = '.MyApp.test';
    });

    afterEach(function () {
        config.public_url = public_url;
        config.cookie.domain = domain;
    });

    const pairs_taken = [
        ['https://notes.myapp.test', 'notes.myapp.test'],
        ['https://notes.myapp.test', 'Notes.MyApp.test'],
        ['https://notes.myapp.test:8443', 'notes.myapp.test:8443'],
        ['https://myapp.test', 'myapp.test'],
        ['https://a.b.myapp.test', 'a.b.myapp.test'],
        ['https://apps.myapp.test:8443', 'apps.myapp.test:8443'],
    ];
    for (const [origin, host] of pairs_taken) {
        it(`takes ${origin} asking ${host}`, function () {
            assert.strictEqual(is_origin_of_host_under_cookie_domain(origin, host), true);
        });
    }

    const pairs_refused = [
        ['https://wiki.myapp.test', 'notes.myapp.test'],
        ['https://notes.myapp.test:8443', 'notes.myapp.test'],
        ['https://notes.myapp.test', 'notes.myapp.test:8443'],
        ['https://notes.myapp.test', 'notes.myapp.test:443'],
        ['http://notes.myapp.test', 'notes.myapp.test'],
        ['https://evil.test', 'notes.myapp.test'],
        ['https://evil.test', 'evil.test'],
        ['https://evilmyapp.test', 'evilmyapp.test'],
        ['https://myapp.test.evil.test', 'myapp.test.evil.test'],
        ['https://notes.myapp.test.', 'notes.myapp.test.'],
        ['https://ann@notes.myapp.test', 'notes.myapp.test'],
        ['https://notes.myapp.test/', 'notes.myapp.test'],
        ['https://NOTES.myapp.test', 'notes.myapp.test'],
        ['https://notes.myapp.test', 'ann@notes.myapp.test'],
        ['https://notes.myapp.test', 'notes.myapp.test/path'],
        ['https://notes.myapp.test', 'notes.myapp.test?a=1'],
        ['https://notes.myapp.test', 'notes.myapp.test:99999'],
        ['https://notes.myapp.test', ''],
        ['https://notes.myapp.test', undefined],
        ['null', 'notes.myapp.test'],
        ['', 'notes.myapp.test'],
        [undefined, 'notes.myapp.test'],
    ];
    for (const [origin, host] of pairs_refused) {
        it(`refuses ${JSON.stringify(origin)} asking ${JSON.stringify(host)}`, function () {
            assert.strictEqual(is_origin_of_host_under_cookie_domain(origin, host), false);
        });
    }

    it('refuses every host without a cookie domain', function () {
        config.cookie.domain = null;
        assert.strictEqual(is_origin_of_host_under_cookie_domain('https://notes.myapp.test', 'notes.myapp.test'), false);
        assert.strictEqual(is_origin_of_host_under_cookie_domain('https://apps.myapp.test:8443', 'apps.myapp.test:8443'), false);
    });

});

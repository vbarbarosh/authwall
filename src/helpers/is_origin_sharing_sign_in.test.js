const assert = require('assert');
const config = require('../../config');
const is_origin_sharing_sign_in = require('./is_origin_sharing_sign_in');

describe('is_origin_sharing_sign_in', function () {

    let public_url = null;
    let domain = null;

    beforeEach(function () {
        public_url = config.public_url;
        domain = config.cookie.domain;
        config.public_url = 'https://notes.myapp.test';
        config.cookie.domain = '.MyApp.test';
    });

    afterEach(function () {
        config.public_url = public_url;
        config.cookie.domain = domain;
    });

    for (const origin of ['https://notes.myapp.test', 'https://notes.myapp.test:8443', 'https://wiki.myapp.test', 'https://myapp.test', 'https://a.b.myapp.test']) {
        it(`takes ${origin} for one that shares the sign-in`, function () {
            assert.strictEqual(is_origin_sharing_sign_in(origin), true);
        });
    }

    for (const origin of ['http://wiki.myapp.test', 'https://evil.test', 'https://myapp.test.evil.test', 'https://evilmyapp.test', 'null', '', 'wiki.myapp.test']) {
        it(`takes ${JSON.stringify(origin)} for one that does not`, function () {
            assert.strictEqual(is_origin_sharing_sign_in(origin), false);
        });
    }

    it('takes the public URL\'s host alone without a cookie domain', function () {
        config.cookie.domain = null;
        assert.strictEqual(is_origin_sharing_sign_in('https://notes.myapp.test:5173'), true);
        assert.strictEqual(is_origin_sharing_sign_in('https://wiki.myapp.test'), false);
    });

});

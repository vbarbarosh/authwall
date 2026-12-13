const assert = require('assert');
const urlxxx = require('./urlxxx');

describe('urlxxx', function () {

    it('leaves a URL with no parameter, or with a return alone, untouched', function () {
        assert.strictEqual(urlxxx('/auth/sign-in?return=%2Fprofile'), '/auth/sign-in?return=%2Fprofile');
        assert.strictEqual(urlxxx('/auth/status'), '/auth/status');
        assert.strictEqual(urlxxx('https://example.com/a'), 'https://example.com/a');
    });

    // AW-149: the app behind names its parameters, and no list knows them
    it('hides the value of a parameter whatever its name', function () {
        for (const name of ['api_key', 'apikey', 'key', 'signature', 'sig', 'X-Amz-Signature', 'auth', 'sid', 'jwt', 'otp', 'email', 'q', 'page', 'b']) {
            assert.strictEqual(urlxxx(`/app/report?${name}=Winter-1`), `/app/report?${name}=%5BFiltered%5D`);
        }
        assert.strictEqual(urlxxx('https://example.com/a?b=c'), 'https://example.com/a?b=%5BFiltered%5D');
    });

    it('hides a parameter written with no value, for it is one', function () {
        assert.strictEqual(urlxxx('/unsubscribe?eyJhbGciOiJIUzI1NiJ9'), '/unsubscribe?%5BFiltered%5D=');
        assert.strictEqual(urlxxx('/app/list?page=2&eyJhbGciOiJIUzI1NiJ9'), '/app/list?page=%5BFiltered%5D&%5BFiltered%5D=');
    });

    it('shows a provider\'s reason beside the hidden state', function () {
        assert.strictEqual(
            urlxxx('/auth/google/callback?error=access_denied&state=login_otk27'),
            '/auth/google/callback?error=access_denied&state=%5BFiltered%5D'
        );
    });

    it('redacts one-time tokens on a relative request URL', function () {
        assert.strictEqual(
            urlxxx('/auth/magic-link/confirm?token=cf0bbd31074e5df6'),
            '/auth/magic-link/confirm?token=%5BFiltered%5D'
        );
    });

    it('redacts OAuth code and state', function () {
        assert.strictEqual(
            urlxxx('/auth/google/callback?state=login_otk27&code=4%2F0Aci98E'),
            '/auth/google/callback?state=%5BFiltered%5D&code=%5BFiltered%5D'
        );
    });

    it('keeps the name of every parameter, and its place', function () {
        assert.strictEqual(
            urlxxx('/auth/google/callback?code=secret&scope=email&authuser=0'),
            '/auth/google/callback?code=%5BFiltered%5D&scope=%5BFiltered%5D&authuser=%5BFiltered%5D'
        );
    });

    it('matches sensitive names by substring, case-insensitively', function () {
        assert.strictEqual(urlxxx('/x?AccessToken=a'), '/x?AccessToken=%5BFiltered%5D');
        assert.strictEqual(urlxxx('/x?client_secret=a'), '/x?client_secret=%5BFiltered%5D');
        assert.strictEqual(urlxxx('/x?new_password=a'), '/x?new_password=%5BFiltered%5D');
    });

    it('redacts absolute URLs too', function () {
        assert.strictEqual(
            urlxxx('https://authwall.test/auth/email-verify/confirm?token=abc'),
            'https://authwall.test/auth/email-verify/confirm?token=%5BFiltered%5D'
        );
    });

    it('redacts a token inside a return URL, at any depth (AW-116)', function () {
        assert.strictEqual(
            urlxxx('/auth/sign-in?return=%2Fauth%2Femail-verify%2Fconfirm%3Ftoken%3Dabc123'),
            '/auth/sign-in?return=%2Fauth%2Femail-verify%2Fconfirm%3Ftoken%3D%255BFiltered%255D'
        );
        assert.strictEqual(
            urlxxx('https://authwall.test/auth/sign-in?return=https%3A%2F%2Fauthwall.test%2Fauth%2Femail-verify%2Fconfirm%3Ftoken%3Dabc123'),
            'https://authwall.test/auth/sign-in?return=https%3A%2F%2Fauthwall.test%2Fauth%2Femail-verify%2Fconfirm%3Ftoken%3D%255BFiltered%255D'
        );
        assert.strictEqual(urlxxx('/a?next=%2Fb%3Freturn%3D%252Fc%253Ftoken%253Dabc123').includes('abc123'), false);
    });

    it('hides a return whole below the depth it reads', function () {
        let url = '/f?token=abc123';
        for (const path of ['/e', '/d', '/c', '/b', '/a']) {
            url = `${path}?return=${encodeURIComponent(url)}`;
        }
        assert.strictEqual(urlxxx(url).includes('abc123'), false);
    });

    it('shows where a return leads, and hides the values it carries there', function () {
        assert.strictEqual(urlxxx('/auth/sign-in?return=%2Freports'), '/auth/sign-in?return=%2Freports');
        assert.strictEqual(urlxxx('/auth/sign-in?return=%2Freports%3Fyear%3D2026'), '/auth/sign-in?return=%2Freports%3Fyear%3D%255BFiltered%255D');
    });

    it('returns non-string and unparsable input unchanged', function () {
        assert.strictEqual(urlxxx(null), null);
        assert.strictEqual(urlxxx(undefined), undefined);
        assert.strictEqual(urlxxx(''), '');
    });

});

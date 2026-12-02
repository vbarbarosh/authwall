const assert = require('assert');
const make_config = require('../../../config/make_config');

const BASE = {
    AUTHWALL_SECRET: '12345678901234567890123456789012',
    AUTHWALL_PUBLIC_URL: 'http://authwall.test',
    AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
    AUTHWALL_MAILER: 'fake',
};
const MESSAGE = 'names X-Auth-User, the header Authwall sets alone to tell the app who is signed in (docs/security.md)';

// See x_auth_user_in_a_header_setting_stops_the_start.md.
describe('X-Auth-User in a header setting stops the start | stories', function () {

    it('refuses X-Auth-User in AUTHWALL_SET_HEADERS, in any case or spelling', function () {
        for (const name of ['X-Auth-User', 'x-auth-user', 'X_Auth_User']) {
            assert.throws(() => make_config({...BASE, AUTHWALL_SET_HEADERS: `${name}=admin`}), {message: `AUTHWALL_SET_HEADERS entry 1 ${MESSAGE}`}, name);
        }
    });

    it('refuses X-Auth-User in AUTHWALL_UNSET_HEADERS, as the docs\' old example had it', function () {
        for (const name of ['X-Auth-User', 'X_AUTH_USER']) {
            assert.throws(() => make_config({...BASE, AUTHWALL_UNSET_HEADERS: `${name};X-Forwarded-User`}), {message: `AUTHWALL_UNSET_HEADERS entry 1 ${MESSAGE}`}, name);
        }
    });

    it('loads other headers as before, the docs\' example among them', function () {
        assert.deepStrictEqual(make_config({...BASE, AUTHWALL_SET_HEADERS: 'X-Auth-Team=notes'}).upstream.set_headers, [{name: 'X-Auth-Team', value: 'notes'}]);
        assert.deepStrictEqual(make_config({...BASE, AUTHWALL_UNSET_HEADERS: 'X-Forwarded-User;Remote-User'}).upstream.unset_headers, ['X-Forwarded-User', 'Remote-User']);
    });

});

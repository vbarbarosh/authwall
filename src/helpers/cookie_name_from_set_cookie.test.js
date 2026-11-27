const assert = require('assert');
const cookie_name_from_set_cookie = require('./cookie_name_from_set_cookie');

describe('cookie_name_from_set_cookie', function () {

    it('reads the name before the first "=", whatever the attributes', function () {
        assert.strictEqual(cookie_name_from_set_cookie('authwall.sid=s%3Ax.y'), 'authwall.sid');
        assert.strictEqual(cookie_name_from_set_cookie('authwall.sid=x; Path=/private; Domain=example.com; HttpOnly'), 'authwall.sid');
        assert.strictEqual(cookie_name_from_set_cookie('app=a=b; Path=/'), 'app');
        assert.strictEqual(cookie_name_from_set_cookie('authwall.sid=; Max-Age=0'), 'authwall.sid');
    });

    it('trims the name, as the browser does', function () {
        assert.strictEqual(cookie_name_from_set_cookie(' authwall.sid =x'), 'authwall.sid');
        assert.strictEqual(cookie_name_from_set_cookie('\tauthwall.sid\t=x'), 'authwall.sid');
    });

    it('reads a nameless cookie by its value, which comes back alone', function () {
        assert.strictEqual(cookie_name_from_set_cookie('=authwall.sid=x; Path=/private'), 'authwall.sid');
        assert.strictEqual(cookie_name_from_set_cookie(' = authwall.sid =x'), 'authwall.sid');
        assert.strictEqual(cookie_name_from_set_cookie('==authwall.sid=x'), '');
    });

    it('is null for a cookie that comes back without a name', function () {
        assert.strictEqual(cookie_name_from_set_cookie('authwall.sid'), null);
        assert.strictEqual(cookie_name_from_set_cookie('=authwall.sid'), null);
        assert.strictEqual(cookie_name_from_set_cookie('authwall.sid; a=b'), null);
        assert.strictEqual(cookie_name_from_set_cookie(''), null);
    });

    it('keeps the case: Authwall.sid is another cookie', function () {
        assert.strictEqual(cookie_name_from_set_cookie('Authwall.sid=x'), 'Authwall.sid');
    });

});

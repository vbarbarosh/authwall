const assert = require('assert');
const parse_authwall_seed = require('./parse_authwall_seed');

describe('parse_authwall_seed', function () {

    it('reads the compact form and the JSON form', function () {
        assert.deepStrictEqual(parse_authwall_seed('admin:pass-1:admin@myapp.test;ops:pass-2:'), [
            {username: 'admin', password: 'pass-1', email: ['admin@myapp.test']},
            {username: 'ops', password: 'pass-2', email: []},
        ]);
        assert.deepStrictEqual(parse_authwall_seed('[{"username":"admin","password":"pass-1","emails":"admin@myapp.test"}]'), [
            {username: 'admin', password: 'pass-1', display_name: undefined, email: ['admin@myapp.test']},
        ]);
    });

    // AW-128: the password was cut at its ":" and the rest read as the addresses.
    it('refuses a compact entry of more than three fields by its place, without quoting it', function () {
        const seed = 'ops:pass-2:;admin:Winter:PASSWORD-1:admin@myapp.test';
        assert.throws(function () {
            parse_authwall_seed(seed);
        }, function (e) {
            assert.strictEqual(e.message, 'AUTHWALL_SEED: entry 2 has more than three fields; a password with ":" or ";" in it goes in the JSON form');
            assert.ok(!String(e.stack).includes('PASSWORD'), e.stack);
            return true;
        });
    });

    it('refuses a compact entry with no ":" by its place, without quoting it', function () {
        const seed = 'admin:Winter-PASSWORD-1:a@myapp.test;b@myapp.test';
        assert.throws(function () {
            parse_authwall_seed(seed);
        }, function (e) {
            assert.strictEqual(e.message, 'AUTHWALL_SEED: entry 2 has no ":"; an entry is username:password:emails, and "," separates its addresses');
            assert.ok(!String(e.stack).includes('myapp'), e.stack);
            return true;
        });
    });

    it('reads a compact entry of two fields, and one with an empty name', function () {
        assert.deepStrictEqual(parse_authwall_seed('alice:pass-1;:pass-2:cara@myapp.test;'), [
            {username: 'alice', password: 'pass-1', email: []},
            {username: '', password: 'pass-2', email: ['cara@myapp.test']},
        ]);
    });

    // AW-127: an uncaught JSON.parse error printed the seed, passwords and all.
    it('refuses JSON that does not parse without quoting it', function () {
        const seed = '[{"username":"admin","password":"Winter-PASSWORD-1" "emails":[]}]';
        assert.throws(function () {
            parse_authwall_seed(seed);
        }, function (e) {
            assert.strictEqual(e.message, 'AUTHWALL_SEED: not valid JSON');
            assert.ok(!String(e.stack).includes('PASSWORD'), e.stack);
            return true;
        });
    });

    it('refuses a JSON seed that is not an array of objects', function () {
        for (const seed of ['[1, 2]', '[null]', '[["admin", "Winter-PASSWORD-1"]]']) {
            assert.throws(function () {
                parse_authwall_seed(seed);
            }, /^Error: AUTHWALL_SEED: a JSON seed is an array of objects$/, seed);
        }
    });

    // AW-114: bcrypt reads 72 bytes of a password, and the rest did not count.
    it('refuses a password of more than 72 bytes by its place, without quoting it, in every form', function () {
        const long = 'PASSWORD-'.repeat(9);
        const cases = [
            [`ops:pass-1;admin:${long}:admin@myapp.test`, 'AUTHWALL_SEED: entry 2'],
            [JSON.stringify([{username: 'ops', password: 'pass-1'}, {username: 'admin', password: long}]), 'AUTHWALL_SEED: entry 2'],
            // A list written in config/settings.yaml is named by its own
            // place: AUTHWALL_SEED reaches the parser as a string.
            [[{username: 'ops', password: 'pass-1'}, {username: 'admin', password: long}], 'config/settings.yaml seed_users: user 2'],
        ];
        for (const [seed, place] of cases) {
            assert.throws(function () {
                parse_authwall_seed(seed);
            }, function (e) {
                assert.strictEqual(e.message, `${place} has a password of more than 72 bytes, of which bcrypt reads 72: what comes after would not count; use a shorter one`);
                assert.ok(!String(e.stack).includes('PASSWORD'), e.stack);
                return true;
            });
        }
    });

    it('reads a password of 72 bytes, in letters or in euro signs', function () {
        assert.strictEqual(parse_authwall_seed(`admin:${'a'.repeat(72)}`)[0].password.length, 72);
        assert.strictEqual(parse_authwall_seed(`admin:${'€'.repeat(24)}`)[0].password.length, 24);
    });

});

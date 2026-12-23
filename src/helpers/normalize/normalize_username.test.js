const assert = require('assert');
const normalize_username = require('./normalize_username');

describe('normalize_username', function () {

    it('trims and keeps ordinary usernames', function () {
        assert.strictEqual(normalize_username('  mocha  '), 'mocha');
        assert.strictEqual(normalize_username('John Doe'), 'John Doe');
        assert.strictEqual(normalize_username('user.name-01_x'), 'user.name-01_x');
    });

    it('returns null for empty input', function () {
        assert.strictEqual(normalize_username(''), null);
        assert.strictEqual(normalize_username('   '), null);
        assert.strictEqual(normalize_username(null), null);
        assert.strictEqual(normalize_username(undefined), null);
    });

    it('rejects markup, quotes, "@", control characters and over-long values', function () {
        const tab = String.fromCharCode(9);
        const newline = String.fromCharCode(10);
        for (const v of ['<img src=x onerror=alert(1)>', 'a>b', "it's", 'say "hi"', 'a&b', 'a@b', 'a' + tab + 'b', 'a' + newline + 'b', 'x'.repeat(65)]) {
            assert.strictEqual(normalize_username(v), null, JSON.stringify(v));
        }
    });

    it('keys one name in two Unicode spellings alike', function () {
        assert.strictEqual(normalize_username('Jose\u0301'), 'Jos\u00e9');
        assert.strictEqual(normalize_username('  Jos\u00e9 '), 'Jos\u00e9');
    });

    it('refuses a character that the mark after it hides', function () {
        assert.strictEqual(normalize_username('a<\u0338b'), null);
        assert.strictEqual(normalize_username('a>\u0338b'), null);
        assert.strictEqual(normalize_username('a\u226eb'), 'a\u226eb');
    });

    // The size of the column that keeps the name as typed is 255.
    it('measures a name by its shorter spelling, and what is typed with its spaces', function () {
        assert.strictEqual(normalize_username('e\u0301'.repeat(64)), '\u00e9'.repeat(64));
        assert.strictEqual(normalize_username('\u09df'.repeat(64)), '\u09af\u09bc'.repeat(64));
        assert.strictEqual(normalize_username('e\u0301'.repeat(65)), null);
        assert.strictEqual(normalize_username(`${' '.repeat(252)}ann`), 'ann');
        assert.strictEqual(normalize_username(`${' '.repeat(253)}ann`), null);
    });

});

const assert = require('assert');
const normalize_email = require('./normalize_email');

describe('normalize_email', function () {

    it('lowercases and trims', function () {
        assert.strictEqual(normalize_email('  User@Example.COM  '), 'user@example.com');
    });

    it('returns null for empty input', function () {
        assert.strictEqual(normalize_email(''), null);
        assert.strictEqual(normalize_email(null), null);
        assert.strictEqual(normalize_email(undefined), null);
    });

    it('strips dots from gmail.com local part', function () {
        assert.strictEqual(normalize_email('john.doe@gmail.com'), 'johndoe@gmail.com');
        assert.strictEqual(normalize_email('j.o.h.n@gmail.com'), 'john@gmail.com');
        assert.strictEqual(normalize_email('johndoe@gmail.com'), 'johndoe@gmail.com');
    });

    it('strips dots from googlemail.com local part', function () {
        assert.strictEqual(normalize_email('john.doe@googlemail.com'), 'johndoe@googlemail.com');
    });

    it('strips a +tag from gmail.com and googlemail.com local part', function () {
        assert.strictEqual(normalize_email('john+newsletter@gmail.com'), 'john@gmail.com');
        assert.strictEqual(normalize_email('john.doe+anything@gmail.com'), 'johndoe@gmail.com');
        assert.strictEqual(normalize_email('john+a+b@gmail.com'), 'john@gmail.com');
        assert.strictEqual(normalize_email('john+tag@googlemail.com'), 'john@googlemail.com');
    });

    it('rejects a gmail address that is only a +tag', function () {
        assert.strictEqual(normalize_email('+tag@gmail.com'), null);
    });

    it('keeps a +tag for non-google domains', function () {
        assert.strictEqual(normalize_email('john+tag@example.com'), 'john+tag@example.com');
        assert.strictEqual(normalize_email('john+tag@outlook.com'), 'john+tag@outlook.com');
    });

    it('does not strip dots for other domains', function () {
        assert.strictEqual(normalize_email('john.doe@example.com'), 'john.doe@example.com');
        assert.strictEqual(normalize_email('john.doe@outlook.com'), 'john.doe@outlook.com');
    });

});

describe('normalize_email shape', function () {

    it('rejects values that are not a single address', function () {
        const crlf = String.fromCharCode(13, 10);
        for (const v of ['foo', '@x.test', 'a@', 'a@b@c', 'a b@x.test', 'a,b@x.test', 'a@x.test, c@y.test', 'a@x.test,', '<img src=x>@x.test', '"a"@x.test', 'a@[1.2.3.4]', 'a@x.test' + crlf + 'Bcc: c@y.test', 'a'.repeat(65) + '@x.test']) {
            assert.strictEqual(normalize_email(v), null, JSON.stringify(v));
        }
    });

    it('accepts ordinary addresses', function () {
        for (const v of ['a@b', 'first.last+tag@sub.example.co.uk', 'x_y-z@localhost', 'üser@exämple.de']) {
            assert.strictEqual(normalize_email(v), v);
        }
    });

    it('keys one address in two Unicode spellings alike', function () {
        assert.strictEqual(normalize_email('U\u0308SER@Exa\u0308mple.de'), '\u00fcser@ex\u00e4mple.de');
        assert.strictEqual(normalize_email('\u00fcser@ex\u00e4mple.de'), '\u00fcser@ex\u00e4mple.de');
    });

    it('rejects a character that the mark after it hides', function () {
        assert.strictEqual(normalize_email('a<\u0338b@x.test'), null);
        assert.strictEqual(normalize_email('a>\u0338b@x.test'), null);
    });

    // The size of the column that keeps the address as typed.
    it('rejects more than 255 characters as typed, the spaces around it too', function () {
        assert.strictEqual(normalize_email(`${' '.repeat(249)}a@test`), 'a@test');
        assert.strictEqual(normalize_email(`${' '.repeat(250)}a@test`), null);
    });

});

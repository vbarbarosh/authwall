const assert = require('assert');
const parse_domains = require('./parse_domains');

describe('parse_domains', function () {

    it('splits the variable\'s text by commas, trimmed and lowercased, and drops the empty entries', function () {
        assert.deepStrictEqual(parse_domains(' Evil.test , other.test,,'), ['evil.test', 'other.test']);
    });

    it('trims and lowercases the entries of a list, as the settings file gives one', function () {
        assert.deepStrictEqual(parse_domains([' Evil.test', 'other.test ']), ['evil.test', 'other.test']);
    });

    it('writes an accent typed as a character of its own into its letter', function () {
        assert.deepStrictEqual(parse_domains('bu\u0308cher.test'), ['b\u00fccher.test']);
        assert.deepStrictEqual(parse_domains(['bu\u0308cher.test']), ['b\u00fccher.test']);
    });

    it('keeps an empty entry of a list, for the start to refuse', function () {
        assert.deepStrictEqual(parse_domains(['corp.test', ' ']), ['corp.test', '']);
    });

    it('reads nothing as no entries', function () {
        for (const value of [undefined, null, '', []]) {
            assert.deepStrictEqual(parse_domains(value), [], JSON.stringify(value));
        }
    });

});

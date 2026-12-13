const assert = require('assert');
const parse_unset_headers = require('./parse_unset_headers');

describe('parse_unset_headers', function () {

    it('parses semicolon-separated header names', function () {
        assert.deepStrictEqual(parse_unset_headers('X-Forwarded-User;X-Team'), [
            'X-Forwarded-User',
            'X-Team',
        ]);
    });

    it('ignores empty segments and surrounding whitespace', function () {
        assert.deepStrictEqual(parse_unset_headers(' ; X-Forwarded-User ; ; X-Team ; '), [
            'X-Forwarded-User',
            'X-Team',
        ]);
    });

    it('rejects invalid header names by the number of the entry, never its text', function () {
        assert.throws(
            () => parse_unset_headers('Bad Header'),
            /^Error: AUTHWALL_UNSET_HEADERS entry 1 must be a header name of letters, digits and -, with no value: Header-Name$/
        );
        assert.throws(
            () => parse_unset_headers('X-Team;X-Api-Key=s3cret'),
            /^Error: AUTHWALL_UNSET_HEADERS entry 2 must be a header name of letters, digits and -, with no value: Header-Name$/
        );
    });

});

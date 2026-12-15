const assert = require('assert');
const format_email_address = require('./format_email_address');

const tests = [
    ['foo@bar.com', 'foo@bar.com'],

    [{name: '', email: 'foo@bar.com'}, 'foo@bar.com'],
    [{name: null, email: 'foo@bar.com'}, 'foo@bar.com'],
    [{name: undefined, email: 'foo@bar.com'}, 'foo@bar.com'],

    [{name: 'John', email: 'foo@bar.com'}, 'John <foo@bar.com>'],
    [{name: 'John Doe', email: 'foo@bar.com'}, 'John Doe <foo@bar.com>'],
    [{name: 'John, Jr.', email: 'foo@bar.com'}, '"John, Jr." <foo@bar.com>'],

    // quotes
    [{name: 'John "Danger"', email: 'foo@bar.com'}, '"John \\"Danger\\"" <foo@bar.com>'],

    // angle brackets
    [{name: 'John <Danger>', email: 'foo@bar.com'}, '"John <Danger>" <foo@bar.com>'],
    [{name: 'Ann <3', email: 'ann@corp.test'}, '"Ann <3" <ann@corp.test>'],

    // a backslash, escaped as a quote is: one name, one mailbox (AW-09)
    [{name: 'a\\" <mallory@evil.test>, \\"b', email: 'ann@corp.test'}, '"a\\\\\\" <mallory@evil.test>, \\\\\\"b" <ann@corp.test>'],

    // any character that means something in an address is quoted
    [{name: 'mallory@evil.test', email: 'ann@corp.test'}, '"mallory@evil.test" <ann@corp.test>'],
    [{name: 'Ann; Bob: (team)', email: 'ann@corp.test'}, '"Ann; Bob: (team)" <ann@corp.test>'],

    // no control character, which no quoted name may hold
    [{name: 'Ann\r\nBcc: x@evil.test', email: 'ann@corp.test'}, '"AnnBcc: x@evil.test" <ann@corp.test>'],
    [{name: '\r\n', email: 'ann@corp.test'}, 'ann@corp.test'],
    [{name: ' \t ', email: 'ann@corp.test'}, 'ann@corp.test'],

    // array support
    [
        ['a@a.com', {name: 'John', email: 'b@b.com'}],
        'a@a.com, John <b@b.com>'
    ],
];

describe('format_email_address', function () {
    tests.forEach(function ([input, expected]) {
        it(`${JSON.stringify(input)} → ${expected}`, function () {
            const actual = format_email_address(input);
            assert.equal(actual, expected);
        });
    });
});

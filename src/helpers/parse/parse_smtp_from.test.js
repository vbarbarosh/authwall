const assert = require('assert');
const parse_smtp_from = require('./parse_smtp_from');

describe('parse_smtp_from', function () {

    const senders = [
        ['noreply@myapp.test', {name: '', address: 'noreply@myapp.test'}],
        ['<noreply@myapp.test>', {name: '', address: 'noreply@myapp.test'}],
        ['Notes <noreply@myapp.test>', {name: 'Notes', address: 'noreply@myapp.test'}],
        [' Notes<noreply@myapp.test> ', {name: 'Notes', address: 'noreply@myapp.test'}],
        ['Notes, Inc. <noreply@myapp.test>', {name: 'Notes, Inc.', address: 'noreply@myapp.test'}],
        ['"Notes, \\"Inc.\\"" <noreply@myapp.test>', {name: 'Notes, "Inc."', address: 'noreply@myapp.test'}],

        // docker run --env-file keeps the quotes a shell would take off
        ['"Notes <noreply@myapp.test>"', {name: 'Notes', address: 'noreply@myapp.test'}],
        ['Нотатки <noreply@myapp.test>', {name: 'Нотатки', address: 'noreply@myapp.test'}],
    ];
    for (const [value, sender] of senders) {
        it(`reads ${value}`, function () {
            assert.deepStrictEqual(parse_smtp_from(value), sender);
        });
    }

    for (const value of ['Notes', 'Notes <>', 'Notes <noreply>', 'Notes noreply@myapp.test', 'noreply@myapp.test, ann@myapp.test', 'Notes <noreply@myapp.test, ann@myapp.test>', 'Notes <noreply@myapp.test> Ann', '@myapp.test', 'noreply@']) {
        it(`refuses ${value}`, function () {
            assert.throws(() => parse_smtp_from(value), {message: `AUTHWALL_SMTP_FROM must be one address, alone or after a name, as in Notes <noreply@example.com>, got ${JSON.stringify(value)}`});
        });
    }
});

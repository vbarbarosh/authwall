const assert = require('assert');
const ipv4_from_mapped_ipv6 = require('./ipv4_from_mapped_ipv6');

describe('ipv4_from_mapped_ipv6', function () {

    for (const [address, expected] of [
        ['::ffff:198.51.100.1', '198.51.100.1'],
        ['::ffff:c633:6402', '198.51.100.2'],
        ['::FFFF:C633:6403', '198.51.100.3'],
        ['0:0:0:0:0:ffff:198.51.100.4', '198.51.100.4'],
        ['0000:0000:0000:0000:0000:ffff:c633:6405', '198.51.100.5'],
        ['::ffff:0:0', '0.0.0.0'],
        ['::ffff:0:c633:6406', null],
        ['::1', null],
        ['2001:db8::1', null],
        ['198.51.100.7', null],
        ['::ffff:c633:6408]/x', null],
        ['not an address', null],
    ]) {
        it(`takes ${JSON.stringify(address)} as ${JSON.stringify(expected)}`, function () {
            assert.strictEqual(ipv4_from_mapped_ipv6(address), expected);
        });
    }

});

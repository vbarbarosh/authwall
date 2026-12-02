const assert = require('assert');
const client_limit_key = require('./client_limit_key');

describe('client_limit_key', function () {

    for (const [ip, expected] of [
        ['198.51.100.9', '198.51.100.9'],
        ['198.51.100.9:1000', '198.51.100.9'],
        ['::ffff:198.51.100.9', '198.51.100.9'],
        ['::ffff:c633:6409', '198.51.100.9'],
        ['[::ffff:c633:6409]:443', '198.51.100.9'],
        ['0:0:0:0:0:ffff:198.51.100.9', '198.51.100.9'],
        ['2001:db8:1:2::1', '2001:db8:1:2::/64'],
        ['2001:db8:1:2:aaaa:bbbb:cccc:dddd', '2001:db8:1:2::/64'],
        ['2001:0DB8:0001:0002::1', '2001:db8:1:2::/64'],
        ['[2001:db8:1:2::9]:443', '2001:db8:1:2::/64'],
        ['2001:db8:2::1', '2001:db8:2:0::/64'],
        ['::1', '0:0:0:0::/64'],
        ['64:ff9b::1.2.3.4', '64:ff9b:0:0::/64'],
        ['not an address', 'not an address'],
        [undefined, ''],
    ]) {
        it(`keys ${JSON.stringify(ip)} as ${JSON.stringify(expected)}`, function () {
            assert.strictEqual(client_limit_key(ip), expected);
        });
    }

});

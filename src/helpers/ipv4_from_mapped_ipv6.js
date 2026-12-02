const net = require('net');

// The IPv4 an IPv4-mapped IPv6 address (::ffff:0:0/96) stands for, however it
// is written: "::ffff:198.51.100.9", "::ffff:c633:6409" (as Node's URL writes
// it), "0:0:0:0:0:ffff:198.51.100.9". Null for any other value.
function ipv4_from_mapped_ipv6(address)
{
    if (!net.isIPv6(address)) {
        return null;
    }
    const hostname = URL.parse(`http://[${address}]/`)?.hostname ?? '';
    const groups = hostname.match(/^\[::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})\]$/);
    if (!groups) {
        return null;
    }
    const high = parseInt(groups[1], 16);
    const low = parseInt(groups[2], 16);
    return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

module.exports = ipv4_from_mapped_ipv6;

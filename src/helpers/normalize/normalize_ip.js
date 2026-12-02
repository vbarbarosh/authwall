const ipv4_from_mapped_ipv6 = require('../ipv4_from_mapped_ipv6');

// An IPv4-mapped address as its IPv4, however it is written; any other as it
// came.
function normalize_ip(ip)
{
    return ipv4_from_mapped_ipv6(ip) ?? ip;
}

module.exports = normalize_ip;

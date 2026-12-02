const ipv4_from_mapped_ipv6 = require('./ipv4_from_mapped_ipv6');
const net = require('net');

// The client a limit counts, from its address (AW-07). One person on IPv6
// holds a whole /64 (a home line, a phone, a server), so its addresses are one
// client; an IPv4-mapped one is its IPv4, however it is written; a port, as
// some proxies write it into X-Forwarded-For ("198.51.100.9:1000",
// "[2001:db8::1]:443"), is no part of the client. Anything else is counted as
// it came.
function client_limit_key(ip)
{
    const address = address_without_port(String(ip ?? ''));
    if (net.isIPv4(address)) {
        return address;
    }
    if (!net.isIPv6(address)) {
        return address;
    }

    const mapped = ipv4_from_mapped_ipv6(address);
    if (mapped) {
        return mapped;
    }

    return `${ipv6_groups(address).slice(0, 4).join(':')}::/64`;
}

// "198.51.100.9:1000" and "[2001:db8::1]:443" without their ports; a bare
// IPv6 address has colons of its own and no port.
function address_without_port(value)
{
    const bracketed = value.match(/^\[([^\]]+)\](?::\d+)?$/);
    if (bracketed) {
        return bracketed[1];
    }
    const ipv4_port = value.match(/^(\d+\.\d+\.\d+\.\d+):\d+$/);
    if (ipv4_port) {
        return ipv4_port[1];
    }
    return value;
}

// The eight groups of an IPv6 address, "::" spelled out, a dotted IPv4 tail
// as its two groups, and each group without its leading zeros; a zone
// ("%eth0") is dropped.
function ipv6_groups(address)
{
    const [head, tail] = address.split('%')[0].toLowerCase().split('::');
    const left = head ? head.split(':').flatMap(ipv4_tail_groups) : [];
    const right = (tail === undefined) ? [] : (tail ? tail.split(':').flatMap(ipv4_tail_groups) : []);
    const zeros = (tail === undefined) ? [] : Array(8 - left.length - right.length).fill('0');
    return [...left, ...zeros, ...right].map(v => v.replace(/^0+(?=.)/, ''));
}

// "1.2.3.4" as the two groups it stands for, "102:304"; a group as it is.
function ipv4_tail_groups(group)
{
    if (!group.includes('.')) {
        return [group];
    }
    const [a, b, c, d] = group.split('.').map(Number);
    return [((a*256) + b).toString(16), ((c*256) + d).toString(16)];
}

module.exports = client_limit_key;

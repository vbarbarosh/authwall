const os = require('os');

// Whether this machine has [::1] for a test's client to come from: a
// container of an older Docker, or a machine with IPv6 off, has none.
function is_ipv6_loopback_here()
{
    return Object.values(os.networkInterfaces()).flat().some(v => v.address === '::1');
}

module.exports = is_ipv6_loopback_here;

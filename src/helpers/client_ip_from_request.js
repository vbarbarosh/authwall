const normalize_ip = require('./normalize/normalize_ip');
const proxyaddr = require('proxy-addr');

// The client's address: the connection's own, or the one a trusted proxy
// names. A server that listens on "::", as the image does, gets an IPv4
// client as "::ffff:203.0.113.7", and some proxies write one so in
// X-Forwarded-For. It is 203.0.113.7 here, so the app behind, the sign-in
// history and the log name one client one way.
function client_ip_from_request(req, trust_proxy)
{
    return normalize_ip(proxyaddr(req, trust_proxy));
}

module.exports = client_ip_from_request;

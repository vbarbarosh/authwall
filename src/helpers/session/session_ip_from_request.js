const normalize_ip = require('../normalize/normalize_ip');

// The request's address as a session keeps it, in sessions.ip's 64
// characters, cut as an auth event's is: with AUTHWALL_TRUST_PROXY=any it is
// the client's own words, and a longer one failed the session's write on
// MySQL and PostgreSQL. Null when the request has none.
function session_ip_from_request(req)
{
    if (typeof req.ip !== 'string') {
        return null;
    }
    return Array.from(normalize_ip(req.ip)).slice(0, 64).join('');
}

module.exports = session_ip_from_request;

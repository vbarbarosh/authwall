const normalize_text = require('../normalize/normalize_text');

// The size of sessions.ua.
const SESSION_UA_LENGTH = 512;

// The request's browser as a session keeps it: the client writes it, any
// length, and a longer one failed the session's write on MySQL and
// PostgreSQL, so that browser got no session at all. Cut by character as
// an auth event's is; 'n/a' when the request names none.
function session_ua_from_request(req)
{
    const ua = req.headers['user-agent'];
    if (typeof ua !== 'string') {
        return 'n/a';
    }
    const session_ua = Array.from(normalize_text(ua)).slice(0, SESSION_UA_LENGTH).join('');
    return session_ua || 'n/a';
}

module.exports = session_ua_from_request;

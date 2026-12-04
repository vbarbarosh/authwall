const const_cookie = require('../const/const_cookie');

// How many times a Cookie header names Authwall's session cookie.
function session_cookie_count(cookie_header)
{
    return String(cookie_header ?? '').split(';').filter(v => v.split('=')[0].trim() === const_cookie.session).length;
}

module.exports = session_cookie_count;

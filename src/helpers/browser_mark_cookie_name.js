const config = require('../../config');

// The cookie of the marks a browser gets when it signs in
// (browser_mark_give): the session cookie's name and ".mark", so that a
// second Authwall on the same host name, which names its session cookie
// otherwise, has its own.
function browser_mark_cookie_name()
{
    return `${config.cookie.name}.mark`;
}

module.exports = browser_mark_cookie_name;

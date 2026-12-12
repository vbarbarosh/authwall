const config = require('../../config');

// The cookie of the key a browser gets when it signs in (browser_key_give):
// the session cookie's name and ".browser", so that a second Authwall on the
// same host name, which names its session cookie otherwise, has its own.
function browser_key_cookie_name()
{
    return `${config.cookie.name}.browser`;
}

module.exports = browser_key_cookie_name;

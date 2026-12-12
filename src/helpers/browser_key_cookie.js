const browser_key_cookie_name = require('./browser_key_cookie_name');
const config = require('../../config');

const DAY_SECONDS = 86400;

const SAME_SITE = {lax: 'Lax', strict: 'Strict', none: 'None'};

// The Set-Cookie of the key a browser gets when it signs in or proves it is
// the owner (browser_key_give), kept as long as the session cookie and sent
// to Authwall's own pages alone. The session cookie is sent with every
// request of the host, the app's pages too, and to every host of
// AUTHWALL_COOKIE_DOMAIN; this one has no Domain and the path of Authwall's
// pages, so no app's path and no sibling host is sent it.
function browser_key_cookie(value)
{
    const secure = config.cookie.secure ? '; Secure' : '';
    const max_age = config.cookie.max_age_days*DAY_SECONDS;
    return `${browser_key_cookie_name()}=${value}; Path=/auth; Max-Age=${max_age}; HttpOnly${secure}; SameSite=${SAME_SITE[config.cookie.same_site]}`;
}

module.exports = browser_key_cookie;

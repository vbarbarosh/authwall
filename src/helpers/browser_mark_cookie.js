const browser_mark_cookie_name = require('./browser_mark_cookie_name');
const config = require('../../config');
const const_browser_mark = require('./const/const_browser_mark');

const DAY_SECONDS = 86400;

const SAME_SITE = {lax: 'Lax', strict: 'Strict', none: 'None'};

// The Set-Cookie of a browser's marks, the tokens joined by dots. It outlives
// every session, as long as a mark lasts, and a sign-out leaves it: it marks
// the browser, not a session. Secure and SameSite as the session cookie is;
// no Domain and the path of Authwall's pages, so no app's path and no
// sibling host is sent it.
function browser_mark_cookie(value)
{
    const secure = config.cookie.secure ? '; Secure' : '';
    const max_age = const_browser_mark.days*DAY_SECONDS;
    return `${browser_mark_cookie_name()}=${value}; Path=/auth; Max-Age=${max_age}; HttpOnly${secure}; SameSite=${SAME_SITE[config.cookie.same_site]}`;
}

module.exports = browser_mark_cookie;

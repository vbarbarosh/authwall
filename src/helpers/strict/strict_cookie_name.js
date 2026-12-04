const const_cookie = require('../const/const_cookie');
const is_unset = require('./is_unset');

// What a cookie name may hold (RFC 6265: a token of RFC 7230).
const COOKIE_NAME_TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

// A `before` validator for the session cookie's name: unset falls through to
// the field default, authwall.sid. A name of Authwall's family, which every
// Authwall keeps from its app (const_cookie.js), so a second Authwall on the
// same host name never hands its app the first one's session; never the
// erasers' round count. Anything else is a startup error. See strict_enum.
function strict_cookie_name(env_name)
{
    return function (value) {
        if (is_unset(value)) {
            return undefined;
        }
        const name = String(value).trim();
        const family = name.startsWith(const_cookie.family) && (name.length > const_cookie.family.length);
        if (!family || !COOKIE_NAME_TOKEN.test(name) || (name === const_cookie.erase_round)) {
            throw new Error(`${env_name} must be a cookie name starting with "${const_cookie.family}", as authwall.tasks.sid, other than ${const_cookie.erase_round}, got ${JSON.stringify(value)}`);
        }
        return name;
    };
}

module.exports = strict_cookie_name;

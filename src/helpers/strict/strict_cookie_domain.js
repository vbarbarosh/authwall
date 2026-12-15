const is_unset = require('./is_unset');

// What a cookie's Domain may hold, as the cookie module the session cookie
// is written with checks it (cookie 0.7, its domainValueRegExp): labels of
// letters, digits and hyphens, a leading dot allowed.
const COOKIE_DOMAIN = /^([.]?[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)([.][a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;

// A `before` validator for the session cookie's Domain: unset, or
// whitespace alone, leaves the cookie to the host of each answer; a domain
// name is kept; anything else is a startup error. One the cookie module
// refuses, `myapp.test:3000` say, threw at every cookie Authwall set:
// nobody could sign in, while the health check answered 200. See
// strict_enum.
function strict_cookie_domain(env_name)
{
    return function (value) {
        if (is_unset(value) || !String(value).trim()) {
            return undefined;
        }
        const domain = String(value).trim();
        if (!COOKIE_DOMAIN.test(domain)) {
            throw new Error(`${env_name} must be a domain name, as myapp.test or .myapp.test, with no scheme, port or path, got ${JSON.stringify(value)}`);
        }
        return domain;
    };
}

module.exports = strict_cookie_domain;

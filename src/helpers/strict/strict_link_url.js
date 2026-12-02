const strict_http_url = require('./strict_http_url');

// A `before` validator for a URL Authwall hands to others, in a mail, to a
// browser or to a sign-in provider: an http:// or https:// URL
// (strict_http_url) with no user and no password, which would go out with
// every link. The value is never printed.
function strict_link_url(env_name, example)
{
    const check_http_url = strict_http_url(env_name, example);
    return function (value) {
        const trimmed = check_http_url(value);
        if (trimmed === undefined) {
            return undefined;
        }
        const url = new URL(trimmed);
        if (url.username || url.password) {
            throw new Error(`${env_name} must have no user and no password, such as ${example}`);
        }
        return trimmed;
    };
}

module.exports = strict_link_url;

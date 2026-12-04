const config = require('../../config');

// Whether a page of this origin shares Authwall's sign-in: the browser sends
// it the session cookie. A page on the public URL's host, on any port, since
// a cookie is the host's on every port; or on a host under the cookie
// domain. The scheme is the public URL's: a page on http may not ask for
// what an https sign-in holds. "null", a sandboxed page's origin, shares
// nothing.
function is_origin_sharing_sign_in(origin)
{
    const url = URL.parse(origin);
    if (url === null) {
        return false;
    }
    const public_url = new URL(config.public_url);
    if (url.protocol !== public_url.protocol) {
        return false;
    }
    if (url.hostname === public_url.hostname) {
        return true;
    }
    const domain = config.cookie.domain?.replace(/^\./, '').toLowerCase();
    if (!domain) {
        return false;
    }
    return (url.hostname === domain) || url.hostname.endsWith(`.${domain}`);
}

module.exports = is_origin_sharing_sign_in;

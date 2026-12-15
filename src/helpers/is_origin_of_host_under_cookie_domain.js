const config = require('../../config');

// Whether a page of this origin asks for a socket of its own host, a host
// under the cookie domain: an app beside the public URL, which the session
// cookie reaches, opening its own socket. A page of one app asking for
// another's socket is refused: an open socket reads all the other app says,
// and no CORS answer stands between them. The origin is as a browser sends
// it, the public URL's scheme and the host, letter for letter; the host is
// a host and a port, nothing more. Without a cookie domain the public URL
// alone holds the sign-in.
function is_origin_of_host_under_cookie_domain(origin, host)
{
    const domain = config.cookie.domain?.replace(/^\./, '').toLowerCase();
    if (!domain || !host) {
        return false;
    }
    const {protocol} = new URL(config.public_url);
    const host_url = URL.parse(`${protocol}//${host}`);
    if ((host_url === null) || (host_url.host !== String(host).toLowerCase())) {
        return false;
    }
    if ((host_url.hostname !== domain) && !host_url.hostname.endsWith(`.${domain}`)) {
        return false;
    }
    return origin === host_url.origin;
}

module.exports = is_origin_of_host_under_cookie_domain;

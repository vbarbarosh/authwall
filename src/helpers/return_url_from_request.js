const allowed_return_url = require('./allowed_return_url');
const config = require('../../config');
const is_relative_url = require('./is_relative_url');

// The page a sign-in comes back to, from the request's ?return, for a way
// back through the public URL: a mailed link, a provider's callback. A path
// is taken on the host the sign-in began on: begun on another host than the
// public URL's, as when one Authwall signs people in to several apps under
// one cookie domain, the path alone landed on the public URL's app
// (AW-155). The host is the one the request names, held to
// allowed_return_url() as any return is; another, or a Host header that is
// no host, keeps the path, which lands on the public URL's host.
function return_url_from_request(req)
{
    const return_url = allowed_return_url(req.query.return);
    if ((return_url === null) || !is_relative_url(return_url) || !req.host) {
        return return_url;
    }
    const public_url = new URL(config.public_url);
    const url = URL.parse(return_url, `${public_url.protocol}//${req.host}`);
    if ((url === null) || (url.origin === public_url.origin) || (url.username !== '') || (url.password !== '')) {
        return return_url;
    }
    return allowed_return_url(url.href) ?? return_url;
}

module.exports = return_url_from_request;

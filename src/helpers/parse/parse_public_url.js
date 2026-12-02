const strict_link_url = require('../strict/strict_link_url');

// AUTHWALL_PUBLIC_URL, the base every link is built on: `public_url + path`.
// A user and a password (strict_link_url), a query or a fragment would land
// inside every link, so they stop the start.
// A trailing slash would double the slash, and a mailed link would miss its
// route and land on sign-in, so it is dropped. The scheme and the host are
// lowercased, so `HTTPS://` still makes the cookie Secure by default.
function parse_public_url(value)
{
    const trimmed = strict_link_url('AUTHWALL_PUBLIC_URL', 'https://auth.example.com')(value);
    if (trimmed === undefined) {
        return undefined;
    }
    if (/[?#]/.test(trimmed)) {
        throw new Error('AUTHWALL_PUBLIC_URL must have no query and no fragment, such as https://auth.example.com');
    }
    return new URL(trimmed).href.replace(/\/+$/, '');
}

module.exports = parse_public_url;

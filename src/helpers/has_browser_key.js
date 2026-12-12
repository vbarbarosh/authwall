const browser_key_cookie_name = require('./browser_key_cookie_name');
const crypto_equal = require('./crypto_equal');

// Whether the request comes from a browser that signed in to its session or
// proved there that it is the owner: it carries the key such a browser is
// given (browser_key_give). A copy of the session cookie, read where that
// cookie is sent and the key is not, comes without it. A session of before
// the key has none to ask for until its first proof: true.
function has_browser_key(req)
{
    const key = req.session?.browser_key;
    if (!key) {
        return true;
    }
    // Any of them: a cookie of this name set from a sibling host comes
    // beside the browser's own, and must not lock its owner out.
    const prefix = `${browser_key_cookie_name()}=`;
    const pairs = String(req.headers.cookie ?? '').split(';').map(v => v.trim());
    return pairs.some(v => v.startsWith(prefix) && crypto_equal(v.slice(prefix.length), key));
}

module.exports = has_browser_key;

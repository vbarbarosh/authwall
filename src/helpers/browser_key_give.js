const browser_key_cookie = require('./browser_key_cookie');
const random_base62 = require('./random/random_base62');

const BROWSER_KEY_LENGTH = 32;

// Gives the request's browser the key of its session, made here when the
// session has none: at sign-in (replace_session), and with each proof that
// it is the owner (record_confirmation). A confirmation is spent with the
// key (spend_confirmation): a copy of the session cookie, which comes
// without it, is asked to confirm and cannot. The proof gives it again
// because the cookie is the host's own: a browser signed in at another host
// of AUTHWALL_COOKIE_DOMAIN has the session and not the key, and so has a
// session of before the key.
function browser_key_give(req)
{
    req.session.browser_key ??= random_base62(BROWSER_KEY_LENGTH);
    req.res.append('Set-Cookie', browser_key_cookie(req.session.browser_key));
}

module.exports = browser_key_give;

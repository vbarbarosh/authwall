const Unauthorized = require('./errors/classes/Unauthorized');
const has_browser_key = require('./has_browser_key');

// The ten minutes a confirmation lasts (is_recently_confirmed).
const SIGNED_IN_WINDOW_MS = 10*60*1000;

// Throws unless this session signed in within the last ten minutes: so fresh
// a sign-in stands for "confirm it is you" where the confirmation cannot be
// asked, at the verify step (AW-119). A session is made at sign-in
// (replace_session), and SessionStore reads when into `created_at`. The page
// offers "Sign in again" under this very sentence (ADD_EMAIL_SIGN_IN_AGAIN).
// It stands for the browser that signed in alone: a copy of the session
// cookie comes without that browser's key (browser_key_give).
function assert_signed_in_recently(req)
{
    const created_at = req.session?.created_at;
    if (!created_at || !has_browser_key(req) || ((Date.now() - new Date(created_at).getTime()) >= SIGNED_IN_WINDOW_MS)) {
        throw new Unauthorized('Sign in again before adding an email');
    }
}

module.exports = assert_signed_in_recently;

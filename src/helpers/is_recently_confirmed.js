const has_browser_key = require('./has_browser_key');

const CONFIRMED_WINDOW_MS = 10*60*1000;

// Whether the owner confirmed it is them in this session (routes/confirm.js)
// recently enough to carry out an action that needs the owner. A
// confirmation counts for the browser that gave it: a request that comes
// with the session cookie and without that browser's key has none, and is
// asked to confirm (AW-139).
function is_recently_confirmed(req)
{
    const confirmed_at = req.session?.confirmed_at;
    if (!confirmed_at || !has_browser_key(req)) {
        return false;
    }
    return (Date.now() - new Date(confirmed_at).getTime()) < CONFIRMED_WINDOW_MS;
}

module.exports = is_recently_confirmed;

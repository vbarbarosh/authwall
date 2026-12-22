const browser_mark_hash = require('./browser_mark_hash');
const browser_mark_tokens = require('./browser_mark_tokens');
const db = require('../../db');

// Whether the request's browser is new to the account: other browsers signed
// in to it before, and this one carries the mark of none of them. Asked
// before the sign-in marks it (browser_mark_give). An account no browser is
// marked for, at its first sign-in say, has nothing to tell this one from.
async function is_browser_new(req, user)
{
    const hashes = browser_mark_tokens(req).map(browser_mark_hash);
    const known_hashes = await db('browser_marks').where({user_id: user.id}).pluck('token_hash');
    return (known_hashes.length > 0) && !known_hashes.some(v => hashes.includes(v));
}

module.exports = is_browser_new;

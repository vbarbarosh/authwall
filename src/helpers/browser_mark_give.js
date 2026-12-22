const browser_mark_cookie = require('./browser_mark_cookie');
const browser_mark_hash = require('./browser_mark_hash');
const browser_mark_tokens = require('./browser_mark_tokens');
const const_browser_mark = require('./const/const_browser_mark');
const db = require('../../db');
const random_base62 = require('./random/random_base62');
const random_uid_browser_mark = require('./random/random_uid_browser_mark');

const TOKEN_LENGTH = 32;

// Marks the request's browser as one that signed in to the account, at every
// sign-in by any way in: the limit others spend on the account's names does
// not hold it (browser_mark_find). The browser keeps its marks of other
// accounts; one it has of this account is renewed, the tokens of marks that
// ended are dropped. A new mark deletes the account's past its most recently
// used, and the hourly pass of records_prune the marks no sign-in renewed
// while a mark lasts, so the table grows with the browsers in use alone.
async function browser_mark_give(req, user)
{
    const now = new Date();
    const tokens = browser_mark_tokens(req);
    const hashes = tokens.map(browser_mark_hash);
    const marks = await db('browser_marks').whereIn('token_hash', hashes);
    const mine = marks.find(v => v.user_id === user.id);
    const token = mine ? tokens[hashes.indexOf(mine.token_hash)] : random_base62(TOKEN_LENGTH);
    if (mine) {
        await db('browser_marks').where({id: mine.id}).update({used_at: now});
    }
    else {
        await db('browser_marks').insert({uid: random_uid_browser_mark(), user_id: user.id, token_hash: browser_mark_hash(token), created_at: now, used_at: now});
        const surplus = await db('browser_marks').where({user_id: user.id}).orderBy('used_at', 'desc').orderBy('id', 'desc').offset(const_browser_mark.account_max).pluck('id');
        await db('browser_marks').whereIn('id', surplus).delete();
    }

    const live_hashes = new Set(marks.map(v => v.token_hash));
    const kept = tokens.filter(v => (v !== token) && live_hashes.has(browser_mark_hash(v)));
    kept.push(token);
    req.res.append('Set-Cookie', browser_mark_cookie(kept.slice(-const_browser_mark.browser_max).join('.')));
}

module.exports = browser_mark_give;

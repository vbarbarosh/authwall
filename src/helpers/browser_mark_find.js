const browser_mark_hash = require('./browser_mark_hash');
const browser_mark_tokens = require('./browser_mark_tokens');
const const_browser_mark = require('./const/const_browser_mark');
const db = require('../../db');

const DAY_MS = 24*60*60*1000;

// The mark of the account that holds the name typed, when the request's
// browser carries it and it lasts: the browser signed in to that account
// before (browser_mark_give). Null for any other browser, and for a name no
// account holds. The mark only lifts the limit others spend on the name:
// the password or the code is checked all the same.
async function browser_mark_find(req, name, now = new Date())
{
    const hashes = browser_mark_tokens(req).map(browser_mark_hash);
    if (!hashes.length) {
        return null;
    }
    const mark = await db('browser_marks')
        .join('user_identities', 'user_identities.user_id', 'browser_marks.user_id')
        .join('users', 'users.id', 'browser_marks.user_id')
        .where({'user_identities.type': name.type, 'user_identities.value_normalized': name.value_normalized})
        .whereIn('browser_marks.token_hash', hashes)
        .where('browser_marks.used_at', '>', new Date(now.getTime() - const_browser_mark.days*DAY_MS))
        .first('browser_marks.uid AS mark_uid', 'users.uid AS user_uid');
    return mark ?? null;
}

module.exports = browser_mark_find;

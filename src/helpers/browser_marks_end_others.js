const browser_mark_hash = require('./browser_mark_hash');
const browser_mark_tokens = require('./browser_mark_tokens');
const db = require('../../db');

// Ends every mark of the account but the one the request's browser carries:
// a new password, by a change or a reset, spares no browser that signed in
// with the old one, the browser that set it alone (browser_mark_give).
async function browser_marks_end_others(req, user_id)
{
    const hashes = browser_mark_tokens(req).map(browser_mark_hash);
    await db('browser_marks').where({user_id}).whereNotIn('token_hash', hashes).delete();
}

module.exports = browser_marks_end_others;

const const_confirm_code = require('./const/const_confirm_code');
const db = require('../../db');

// The code this browser asked for, while it can be typed: not used, not past
// its time, with a try left. The one another browser of the account asked for
// confirms nothing here (AW-88).
async function confirm_code_find(session, now)
{
    if (!session.confirm_code_id) {
        return undefined;
    }
    return db('confirm_codes')
        .where({id: session.confirm_code_id, user_id: session.user_id})
        .whereNull('used_at')
        .where('expires_at', '>', now)
        .where('attempts', '<', const_confirm_code.tries_max)
        .first();
}

module.exports = confirm_code_find;

const browser_marks_end_others = require('../browser_marks_end_others');
const db = require('../../../db');
const password_tries_remove = require('../password_tries_remove');
const revoke_pending_tokens = require('../revoke_pending_tokens');

// A new password for an account whose owner lost the old one, in the
// caller's transaction: every link and code still out for the account is
// killed, and every credential minted under the old password goes with it,
// the marks of the browsers too, but the one the request's browser carries.
// Nothing observes the new password beside a surviving old credential, and
// a second reset link an attacker already holds cannot undo the recovery.
// Returns whether the account was still there.
async function users_password_reset(req, user_id, password_hash)
{
    const now = new Date();
    const updated = await db('users').where({id: user_id}).update({password_hash, updated_at: now});
    await revoke_pending_tokens(user_id);
    await db('sessions').where({user_id}).del();
    await db('personal_access_tokens').where({user_id}).whereNull('revoked_at').update({revoked_at: now, updated_at: now});
    await browser_marks_end_others(req, user_id);
    await password_tries_remove(user_id);
    return updated === 1;
}

module.exports = users_password_reset;

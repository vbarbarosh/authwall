const const_user_identity = require('./const/const_user_identity');
const db = require('../../db');

// A borrowed session, or a mailbox read for a moment, can leave links and
// codes in flight: a reset, an email change to the borrower's address, a
// verification of one, a magic link to an address of the account, a code that
// confirms it is the owner. Recovery must kill them all (AW-86).
// All but the reset rows are marked used, not deleted: they carry the resend
// cooldown.
async function revoke_pending_tokens(user_id)
{
    const now = new Date();
    await db('password_reset_tokens').where({user_id}).whereNull('used_at').del();
    await db('email_change_tokens').where({user_id}).whereNull('used_at').update({used_at: now, updated_at: now});
    await db('email_verify_tokens').where({user_id}).whereNull('used_at').update({used_at: now, updated_at: now});
    await db('confirm_codes').where({user_id}).whereNull('used_at').update({used_at: now, updated_at: now});
    // A magic link knows its address, not its account.
    const emails_normalized = await db('user_identities').where({user_id, type: const_user_identity.email}).pluck('value_normalized');
    await db('magic_links').whereIn('email_normalized', emails_normalized).whereNull('used_at').update({used_at: now, updated_at: now});
}

module.exports = revoke_pending_tokens;

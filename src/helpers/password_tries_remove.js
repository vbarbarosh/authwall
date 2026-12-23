const const_user_identity = require('./const/const_user_identity');
const db = require('../../db');

// Takes back the tries counted against the names of an account whose
// password was set anew: they guessed at a password that is no more, and the
// owner signs in with the new one at once, on any device (password_try_reserve).
async function password_tries_remove(user_id)
{
    const names = await db('user_identities').where({user_id}).whereIn('type', [const_user_identity.email, const_user_identity.username]);
    for (const name of names) {
        // Counted in the composed spelling, whichever the account holds.
        await db('password_tries').where({identity_type: name.type, identity_value_normalized: name.value_normalized.normalize('NFC')}).delete();
    }
}

module.exports = password_tries_remove;

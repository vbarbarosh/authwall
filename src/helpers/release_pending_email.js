const const_auth_event = require('./const/const_auth_event');
const db = require('../../db');
const insert_auth_event = require('./insert_auth_event');
const pending_email_find_to_release = require('./pending_email_find_to_release');

// Whether a pending address of another account let go of it for this claim:
// which one does, and why, is pending_email_find_to_release. Called where the
// claim takes the address, past everything that can refuse it: a claim
// refused on the way there has taken nothing (AW-125). In a transaction it
// comes after the first write: one that reads before it writes cannot wait
// for SQLite's lock.
async function release_pending_email(req, email_normalized, {user_id = null, proof = false, seed = false, now = new Date()} = {})
{
    const pending_email = await pending_email_find_to_release(email_normalized, {user_id, proof, seed, now});
    if (!pending_email) {
        return false;
    }

    const {ident, reason} = pending_email;
    await db.transaction(async function () {
        await db('user_identities').where({id: ident.id}).whereNull('verified_at').delete();
        await db('email_verify_tokens').where({user_id: ident.user_id, email_normalized}).delete();
    });
    await insert_auth_event({
        req,
        user: {id: ident.user_id},
        ident,
        event_type: const_auth_event.identity_removed,
        custom: {reason},
    });
    return true;
}

module.exports = release_pending_email;

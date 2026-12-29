const config = require('../../config');
const const_user_identity = require('./const/const_user_identity');
const date_add_minutes = require('@vbarbarosh/node-helpers/src/date_add_minutes');
const db = require('../../db');
const has_other_way_in = require('./has_other_way_in');

// The pending address of another account that lets go of it for this claim,
// with the reason and whether its account goes with it, or null: nothing is
// changed here, so a claim is judged before anything is taken for it (AW-125).
// A pending address proves nothing, and holding it locked its owner out
// (AW-82, AW-06), so it yields: to a proof that the claimant reads the mailbox
// (a magic link, a provider's verified address), when that account has another
// way in; to the mailed link's "Not my account" (not_mine); and to any claim
// once nobody confirmed it within the confirmation window. An account with no
// other way in keeps it until then: its own mailed link hands it over (AW-25),
// or takes the address off it (AW-180).
// Where confirming is not required nobody is asked to confirm, and the
// window says nothing: there the address goes to a proof alone, never to a
// plain claim, which took it from an account in use (AW-125).
// An account that was let in while nothing asked it to confirm is in use,
// not a sign-up nobody finished: once a confirmed email is required, it
// would have gone with its address to the next sign-up. It never goes to a
// plain claim; a proof still asks its owner first.
// The operator's seed takes it at once: the operator says whose it is.
// A confirmed address never yields.
async function pending_email_find_to_release(email_normalized, {user_id = null, proof = false, not_mine = false, seed = false, now = new Date()} = {})
{
    const ident = await db('user_identities')
        .where({type: const_user_identity.email, value_normalized: email_normalized})
        .whereNull('verified_at')
        .first();
    if (!ident || (ident.user_id === user_id)) {
        return null;
    }

    const stale = await is_stale(ident, now);
    // With no other username, provider or address the account goes with
    // its address (release_pending_email.js).
    const other_ident = await db('user_identities').where({user_id: ident.user_id}).whereNot({id: ident.id}).first('id');
    const removes_account = !other_ident;
    const is_yielded_on_claim = stale && config.confirm_email.required && !(removes_account && await was_let_in(ident.user_id));
    const is_yielded_on_proof = proof && (not_mine || stale || await has_other_way_in({user_id: ident.user_id, email_normalized}));
    if (!seed && !is_yielded_on_claim && !is_yielded_on_proof) {
        return null;
    }
    return {ident, reason: release_reason_from_claim({seed, stale}), removes_account};
}

// The account got past sign-in once with nothing left to confirm
// (replace_session.js).
async function was_let_in(user_id)
{
    const user = await db('users').where({id: user_id}).first('entered_at');
    return Boolean(user?.entered_at);
}

function release_reason_from_claim({seed, stale})
{
    if (seed) {
        return 'pending_email_seeded';
    }
    if (stale) {
        return 'pending_email_stale';
    }
    return 'pending_email_proven_elsewhere';
}

// Older than the confirmation window, and no confirmation link still open.
async function is_stale(ident, now)
{
    if (date_add_minutes(new Date(ident.created_at), config.confirm_email.expires_minutes) > now) {
        return false;
    }
    const open = await db('email_verify_tokens')
        .where({user_id: ident.user_id, email_normalized: ident.value_normalized})
        .whereNull('used_at')
        .where('expires_at', '>', now)
        .first();
    return !open;
}

module.exports = pending_email_find_to_release;

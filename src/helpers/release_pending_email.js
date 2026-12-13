const AccountWouldBeRemoved = require('./errors/classes/AccountWouldBeRemoved');
const config = require('../../config');
const const_auth_event = require('./const/const_auth_event');
const db = require('../../db');
const fs = require('fs/promises');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const insert_auth_event = require('./insert_auth_event');
const pending_email_find_to_release = require('./pending_email_find_to_release');
const users_remove = require('./models/users_remove');

// Whether a pending address of another account let go of it for this claim:
// which one does, and why, is pending_email_find_to_release. Called where the
// claim takes the address, past everything that can refuse it: a claim
// refused on the way there has taken nothing (AW-125). In a transaction it
// comes after the first write: one that reads before it writes cannot wait
// for SQLite's lock.
// With keep_account, a release that would leave the account nothing to sign
// in with is refused, and nothing is changed: a sign-in by link, by code or
// with a provider asks first whose the account is, for it may be the
// person's own, signed up where nobody had to confirm the address. Their
// "not my account" calls again without it.
async function release_pending_email(req, email_normalized, {user_id = null, proof = false, seed = false, keep_account = false, now = new Date()} = {})
{
    const pending_email = await pending_email_find_to_release(email_normalized, {user_id, proof, seed, now});
    if (!pending_email) {
        return false;
    }
    if (keep_account && pending_email.removes_account) {
        throw new AccountWouldBeRemoved();
    }

    const {ident, reason} = pending_email;
    const user_removed = await db.transaction(async function () {
        await db('user_identities').where({id: ident.id}).whereNull('verified_at').delete();
        await db('email_verify_tokens').where({user_id: ident.user_id, email_normalized}).delete();
        await insert_auth_event({
            req,
            user: {id: ident.user_id},
            ident,
            event_type: const_auth_event.identity_removed,
            custom: {reason},
        });
        return user_remove_if_no_identity_left(req, ident.user_id);
    });
    if (user_removed) {
        // The files go with the rows. An outer transaction that is rolled
        // back after this brings the rows back and not a picture.
        await fs.rm(fs_path_resolve(config.uploads_dir, user_removed.slug), {recursive: true, force: true});
    }
    return true;
}

// An account the move leaves with no username, no provider and no other
// address is nobody's to enter: it goes in the same step, its sessions and
// tokens with it (AW-125). A provider that is off still counts: it can be
// switched on again.
async function user_remove_if_no_identity_left(req, user_id)
{
    const user = await db('users').where({id: user_id}).forUpdate().first();
    if (!user || await db('user_identities').where({user_id}).first('id')) {
        return null;
    }
    await users_remove(user_id);
    await insert_auth_event({
        req,
        user: null,
        event_type: const_auth_event.account_removed,
        ident: {value: user.uid, value_normalized: user.uid},
        custom: {user_uid: user.uid, user_slug: user.slug, reason: 'no_identity_left'},
    });
    return user;
}

module.exports = release_pending_email;

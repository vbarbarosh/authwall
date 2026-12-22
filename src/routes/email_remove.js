const BadRequest = require('../helpers/errors/classes/BadRequest');
const access_refusal_from_identities = require('../helpers/access_refusal_from_identities');
const assert_removal_allowed = require('../helpers/assert/assert_removal_allowed');
const assign_primary_email = require('../helpers/assign_primary_email');
const auth_middleware = require('../helpers/middleware/auth_middleware');
const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_auth_event_status = require('../helpers/const/const_auth_event_status');
const const_email = require('../helpers/const/const_email');
const const_user_identity = require('../helpers/const/const_user_identity');
const csrf_middleware = require('../helpers/middleware/csrf_middleware');
const db = require('../../db');
const format_date_pretty_24 = require('../helpers/format/format_date_pretty_24');
const has_email_access_rules = require('../helpers/has_email_access_rules');
const has_way_in = require('../helpers/has_way_in');
const insert_auth_event = require('../helpers/insert_auth_event');
const redirect = require('../helpers/redirect');
const require_confirmation = require('../helpers/require_confirmation');
const revoke_pending_tokens = require('../helpers/revoke_pending_tokens');
const send_email_nothrow = require('../helpers/send_email_nothrow');

const routes = [
    {req: 'POST /auth/email/remove', fn: [auth_middleware, csrf_middleware, email_remove_post]},
];

// POST /auth/email/remove (uid)
async function email_remove_post(req, res)
{
    const user_id = req.session.user_id;
    const uid = req.body.uid ?? null;
    const identities = await db('user_identities').where({user_id});
    const ident = find_email_to_remove(identities, uid);

    if (!ident) {
        await insert_auth_event({
            req,
            ident: {type: const_user_identity.email},
            event_type: const_auth_event.identity_removed,
            event_status: const_auth_event_status.noop,
            custom: {reason: 'not_connected'},
        });
        return redirect(req, res, config.pages.profile);
    }

    const user = await db('users').where({id: user_id}).first();
    await assert_removal_allowed(req, ident, await email_remove_refusal(user, identities, ident));
    // A verified address is a way in and the way back (AW-77); an unverified
    // one authorizes nothing, and a user held at the verify step fixes a typo
    // by removing it.
    if (ident.verified_at) {
        await require_confirmation(req, {reason: 'email_remove', next: config.pages.profile, message: 'Confirm it is you before removing your email', email: ident.value, request_key: uid});
    }

    // Another removal of a way in may be in flight, from a second browser,
    // and the way counted above may be going too: what remains is judged
    // again with the account's row locked, and deleted in that transaction.
    const refusal = await db.transaction(async function () {
        const user_now = await db('users').where({id: user_id}).forUpdate().first();
        const out = await email_remove_refusal(user_now, await db('user_identities').where({user_id}), ident);
        if (out !== null) {
            return out;
        }
        await db('user_identities').where({id: ident.id}).delete();
        // A reset link still out was delivered to this address; it leaves
        // with the address, and so do change and verification links.
        await revoke_pending_tokens(user_id);
        await assign_primary_email(user_id);
        return null;
    });
    await assert_removal_allowed(req, ident, refusal);
    await insert_auth_event({req, ident, event_type: const_auth_event.identity_removed});
    redirect(req, res, config.pages.profile);

    // The removed address hears of it: it was a way back into the account
    // (AW-92, AW-77). An unverified one may not be the owner's.
    if (ident.verified_at) {
        await send_email_nothrow({
            name: const_email.email_removed,
            to: {name: user.display_name, email: ident.value},
            placeholders: {
                display_name: user.display_name,
                email: ident.value,
                date: format_date_pretty_24(new Date()),
                ip: req.session.ip ?? 'n/a',
                sign_in_link: config.public_url + config.pages.sign_in,
            },
        });
    }
}

// The address whose Remove button was pressed, by its uid; null when the
// account holds it no more. A page left open since before the buttons named
// theirs gives none: that can only mean an account's one address.
function find_email_to_remove(identities, uid)
{
    const emails = identities.filter(v => v.type === const_user_identity.email);
    if (uid !== null) {
        return emails.find(v => v.uid === uid) ?? null;
    }
    if (emails.length > 1) {
        throw new BadRequest('Your account has more than one address: reload the page, then remove the one you mean');
    }
    return emails[0] ?? null;
}

// Why removing the address `ident` would leave the account no way in, or
// null.
async function email_remove_refusal(user, identities, ident)
{
    // What remains must still let the owner in, under the flows that are on:
    // a provider that is off, or a username with the password flow off, is
    // no way in (M-02).
    const remaining = identities.filter(v => v.id !== ident.id);
    if (!has_way_in(user, remaining)) {
        return {reason: 'last_identity', message: 'Cannot remove email: it is your only sign-in method'};
    }
    // The only verified address cannot be removed when the account would be
    // stranded without it. With verification required, the next sign-in is
    // held at the verify step, and nothing there lets it add one back. Under
    // email access rules the account must keep a way to meet them
    // (access_refusal_from_identities): without the address, an account with
    // no enabled provider would be refused at every door, its own pages
    // included, and could add nothing back (AW-106). Elsewhere an unverified
    // address authorizes nothing and stays removable: removing and re-adding
    // is how a typo is fixed.
    const is_last_verified = ident.verified_at && !remaining.some(v => (v.type === const_user_identity.email) && v.verified_at);
    const strands_the_account = (is_last_verified && config.confirm_email.required)
        || (has_email_access_rules() && Boolean(await access_refusal_from_identities(remaining)));
    if (strands_the_account) {
        return {reason: ident.verified_at ? 'last_verified_email' : 'last_email_under_access_rules', message: 'Cannot remove email: a verified email is required to sign in'};
    }
    return null;
}

module.exports = routes;

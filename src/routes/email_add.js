const BadRequest = require('../helpers/errors/classes/BadRequest');
const Conflict = require('../helpers/errors/classes/Conflict');
const TooManyRequests = require('../helpers/errors/classes/TooManyRequests');
const assert_signed_in_recently = require('../helpers/assert_signed_in_recently');
const auth_middleware = require('../helpers/middleware/auth_middleware');
const authorize_email = require('../helpers/authorize_email');
const claim_resend_wait = require('../helpers/claim_resend_wait');
const complete_email_verify_request = require('../actions/complete_email_verify_request');
const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_auth_event_status = require('../helpers/const/const_auth_event_status');
const const_user_identity = require('../helpers/const/const_user_identity');
const create_email_verify_token = require('../helpers/create_email_verify_token');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const csrf_middleware = require('../helpers/middleware/csrf_middleware');
const db = require('../../db');
const email_verification_required = require('../helpers/email_verification_required');
const insert_auth_event = require('../helpers/insert_auth_event');
const is_unique_violation = require('../helpers/is_unique_violation');
const make_rate_limit_middleware = require('../helpers/middleware/make_rate_limit_middleware');
const normalize_email = require('../helpers/normalize/normalize_email');
const pending_email_find_to_release = require('../helpers/pending_email_find_to_release');
const pending_email_find_to_replace = require('../helpers/pending_email_find_to_replace');
const random_uid_user_identity = require('../helpers/random/random_uid_user_identity');
const release_pending_email = require('../helpers/release_pending_email');
const require_confirmation = require('../helpers/require_confirmation');
const resend_wait_rows = require('../helpers/resend_wait_rows');
const revoke_pending_tokens = require('../helpers/revoke_pending_tokens');
const user_uploads_remove = require('../helpers/user_uploads_remove');

const SECOND = 1000;
const MINUTE = 60*SECOND;

// Every call sends a confirmation to an address the caller typed in.
const email_add_limiter = make_rate_limit_middleware(5, 60*MINUTE);

const routes = [
    {req: 'POST /auth/email/add', fn: [auth_middleware, csrf_middleware, email_add_limiter, email_add_post]},
];

// POST /auth/email/add
// From a user held at the verify step by the one address they gave, not
// confirmed, the new address takes its place: a mistyped one belongs to a
// stranger, who could open its letter, confirm it on the account, and have a
// password reset mailed to it.
async function email_add_post(req, res)
{
    const {email} = req.body;
    if (!email) {
        throw new BadRequest('Missing email');
    }

    const email_normalized = normalize_email(email);
    if (!email_normalized) {
        throw new BadRequest('Invalid email');
    }
    await authorize_email(email_normalized);

    const user_id = req.session.user_id;
    const replaced_ident = await pending_email_find_to_replace(req);
    await assert_no_other_email(req, user_id, replaced_ident);
    await assert_email_unheld(req, email_normalized, user_id);

    // Same cooldown as a resend: an add/remove loop must not mail the
    // address more often than a verification request would.
    const wait_ms = config.confirm_email.resend_cooldown_seconds*SECOND;
    if (await resend_wait_rows('email_verify_tokens', {email_normalized}, wait_ms).first('id')) {
        await insert_add_in_wait_event(req, email, email_normalized);
        throw new TooManyRequests('Verification email already sent, please wait');
    }

    const now = new Date();
    // The same mailbox again, the form sent as it opened: nothing takes its
    // place, and it is mailed another letter, as Resend does. The spelling
    // is the one typed now.
    if (replaced_ident?.value_normalized === email_normalized) {
        const {token, code} = await create_email_verify_token(user_id, email_normalized, now);
        const token_hash = crypto_hash_sha256(token).toString('base64url');
        if (!await claim_resend_wait('email_verify_tokens', {token_hash}, {email_normalized}, wait_ms)) {
            await insert_add_in_wait_event(req, email, email_normalized);
            throw new TooManyRequests('Verification email already sent, please wait');
        }
        await db('user_identities').where({id: replaced_ident.id}).update({value: email, updated_at: now});
        await complete_email_verify_request(req, res, user_id, {...replaced_ident, value: email}, token, code);
        return;
    }

    // A confirmed address is a way in and the way back: a password reset
    // goes to it, and so does every later "confirm it is you" code. The code
    // mailed to it proves the mailbox, not whose account it joins, so a
    // session alone does not add one (AW-119). Asked last, the confirmation
    // is spent only on an add that goes through. A user held at the verify
    // step fixes a typo here, and the confirmation is shut to them
    // (auth_middleware): a sign-in of the last ten minutes stands for it.
    if (await email_verification_required(req)) {
        assert_signed_in_recently(req);
    }
    else {
        await require_confirmation(req, {reason: 'email_add', next: config.pages.profile, message: 'Confirm it is you before adding an email', email: String(email).trim(), request_key: email_normalized});
    }

    let user_removed;

    const uid = random_uid_user_identity();
    try {
        user_removed = await db.transaction(async function () {
            // Locks the account's row: an add from its other browser waits
            // here until this one is done.
            await db('users').where({id: user_id}).update({updated_at: now});
            if (replaced_ident) {
                // Before the address goes: a sign-in link is found by it.
                await revoke_pending_tokens(user_id);
                await db('user_identities').where({id: replaced_ident.id}).whereNull('verified_at').delete();
            }
            // Asked with the account's row locked: its other browser may
            // have added an address meanwhile, or the one to replace may
            // have been confirmed. Then this add takes nothing.
            if (await db('user_identities').where({user_id, type: const_user_identity.email}).first('id')) {
                throw new Conflict('Email already connected');
            }
            // Here and not before: an add that is asked to confirm, or told
            // to wait, has taken nothing from the other account, and one that
            // fails below takes nothing either (AW-125).
            const out = await release_pending_email(req, email_normalized, {user_id, now});
            await db('user_identities').insert({
                uid,
                user_id,
                type: const_user_identity.email,
                value: email,
                value_normalized: email_normalized,
                created_at: now,
                updated_at: now,
                verified_at: null,
            });
            return out;
        });
    }
    catch (error) {
        // Added a moment before, from this account's other browser or by
        // another account: the answer is the one it would get second.
        if (!is_unique_violation(error) && !(error instanceof Conflict)) {
            throw error;
        }
        await assert_no_other_email(req, user_id, replaced_ident);
        await assert_email_unheld(req, email_normalized, user_id);
        throw error;
    }
    await user_uploads_remove(user_removed);
    const {token, code} = await create_email_verify_token(user_id, email_normalized, now);

    if (replaced_ident) {
        await insert_auth_event({
            req,
            ident: replaced_ident,
            event_type: const_auth_event.identity_removed,
            custom: {reason: 'pending_email_replaced'},
        });
    }
    const ident = await db('user_identities').where({uid}).first();
    await insert_auth_event({
        req,
        ident,
        event_type: const_auth_event.identity_added,
    });
    await complete_email_verify_request(req, res, user_id, ident, token, code);
}

async function insert_add_in_wait_event(req, email, email_normalized)
{
    await insert_auth_event({
        req,
        ident: {type: const_user_identity.email, value: email, value_normalized: email_normalized},
        event_type: const_auth_event.identity_added,
        event_status: const_auth_event_status.noop,
        custom: {reason: 'verification_email_already_sent'},
    });
}

// The form adds an account's first address, or puts the right one in place of
// `replaced_ident` while nobody confirmed it; any other address is changed.
async function assert_no_other_email(req, user_id, replaced_ident)
{
    const email_idents = await db('user_identities').where({user_id, type: const_user_identity.email});
    const current_email_ident = email_idents.find(v => v.verified_at || (v.id !== replaced_ident?.id));
    if (current_email_ident) {
        await insert_auth_event({
            req,
            ident: current_email_ident,
            event_type: const_auth_event.identity_added,
            event_status: const_auth_event_status.noop,
            custom: {reason: 'email_already_connected'},
        });
        throw new Conflict('Email already connected');
    }
}

// An address another account holds, confirmed or still pending, is not added.
// A pending address that yields to this add is not held against it.
async function assert_email_unheld(req, email_normalized, user_id)
{
    const existing_ident = await db('user_identities').where({type: const_user_identity.email, value_normalized: email_normalized}).whereNot({user_id}).first();
    if (existing_ident && !await pending_email_find_to_release(email_normalized, {user_id})) {
        await insert_auth_event({
            req,
            ident: existing_ident,
            event_type: const_auth_event.identity_added,
            event_status: const_auth_event_status.failure,
            custom: {reason: 'email_already_registered'},
        });
        throw new Conflict('Email already registered');
    }
}

module.exports = routes;

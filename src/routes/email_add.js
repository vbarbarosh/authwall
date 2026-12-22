const BadRequest = require('../helpers/errors/classes/BadRequest');
const Conflict = require('../helpers/errors/classes/Conflict');
const TooManyRequests = require('../helpers/errors/classes/TooManyRequests');
const assert_signed_in_recently = require('../helpers/assert_signed_in_recently');
const auth_middleware = require('../helpers/middleware/auth_middleware');
const authorize_email = require('../helpers/authorize_email');
const complete_email_verify_request = require('../actions/complete_email_verify_request');
const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_auth_event_status = require('../helpers/const/const_auth_event_status');
const const_user_identity = require('../helpers/const/const_user_identity');
const create_email_verify_token = require('../helpers/create_email_verify_token');
const csrf_middleware = require('../helpers/middleware/csrf_middleware');
const db = require('../../db');
const email_verification_required = require('../helpers/email_verification_required');
const insert_auth_event = require('../helpers/insert_auth_event');
const is_unique_violation = require('../helpers/is_unique_violation');
const make_rate_limit_middleware = require('../helpers/middleware/rate_limit_middleware');
const normalize_email = require('../helpers/normalize/normalize_email');
const pending_email_find_to_release = require('../helpers/pending_email_find_to_release');
const random_uid_user_identity = require('../helpers/random/random_uid_user_identity');
const release_pending_email = require('../helpers/release_pending_email');
const require_confirmation = require('../helpers/require_confirmation');
const user_uploads_remove = require('../helpers/user_uploads_remove');

const SECOND = 1000;
const MINUTE = 60*SECOND;

// Every call sends a confirmation to an address the caller typed in.
const email_add_limiter = make_rate_limit_middleware(5, 60*MINUTE);

const routes = [
    {req: 'POST /auth/email/add', fn: [auth_middleware, csrf_middleware, email_add_limiter, email_add_post]},
];

// POST /auth/email/add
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
    await assert_no_email_yet(req, user_id);
    await assert_email_unheld(req, email_normalized, user_id);

    // Same cooldown as a resend: an add/remove loop must not mail the
    // address more often than a verification request would.
    const recent = await db('email_verify_tokens').where({email_normalized}).orderBy('id', 'desc').first();
    if (recent && (Date.now() - new Date(recent.created_at).getTime()) < config.confirm_email.resend_cooldown_seconds * SECOND) {
        await insert_auth_event({
            req,
            ident: {type: const_user_identity.email, value: email, value_normalized: email_normalized},
            event_type: const_auth_event.identity_added,
            event_status: const_auth_event_status.noop,
            custom: {reason: 'verification_email_already_sent'},
        });
        throw new TooManyRequests('Verification email already sent, please wait');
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

    const now = new Date();
    const uid = random_uid_user_identity();
    try {
        user_removed = await db.transaction(async function () {
            // The account's row is the transaction's first write: the release
            // reads before it writes, and a transaction that reads first
            // cannot wait for SQLite's lock.
            await db('users').where({id: user_id}).update({updated_at: now});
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
        if (!is_unique_violation(error)) {
            throw error;
        }
        await assert_no_email_yet(req, user_id);
        await assert_email_unheld(req, email_normalized, user_id);
        throw error;
    }
    await user_uploads_remove(user_removed);
    const {token, code} = await create_email_verify_token(user_id, email_normalized, now);

    const ident = await db('user_identities').where({uid}).first();
    await insert_auth_event({
        req,
        ident,
        event_type: const_auth_event.identity_added,
    });
    await complete_email_verify_request(req, res, user_id, ident, token, code);
}

// The form adds an account's first address; one with an address changes it.
async function assert_no_email_yet(req, user_id)
{
    const current_email_ident = await db('user_identities').where({user_id, type: const_user_identity.email}).first();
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
    const existing_ident = await db('user_identities').where({type: const_user_identity.email, value_normalized: email_normalized}).first();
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

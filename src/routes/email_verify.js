const AccountHasNoEmail = require('../helpers/errors/classes/AccountHasNoEmail');
const BadRequest = require('../helpers/errors/classes/BadRequest');
const Forbidden = require('../helpers/errors/classes/Forbidden');
const TooManyAttempts = require('../helpers/errors/classes/TooManyAttempts');
const TooManyRequests = require('../helpers/errors/classes/TooManyRequests');
const Unauthorized = require('../helpers/errors/classes/Unauthorized');
const assign_primary_email = require('../helpers/assign_primary_email');
const auth_middleware = require('../helpers/middleware/auth_middleware');
const bcrypt = require('bcrypt');
const claim_resend_wait = require('../helpers/claim_resend_wait');
const complete_email_verify_confirm = require('../actions/complete_email_verify_confirm');
const complete_email_verify_request = require('../actions/complete_email_verify_request');
const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_auth_event_status = require('../helpers/const/const_auth_event_status');
const const_user_identity = require('../helpers/const/const_user_identity');
const consume_one_time_token = require('../helpers/consume_one_time_token');
const create_email_verify_token = require('../helpers/create_email_verify_token');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const csrf_middleware = require('../helpers/middleware/csrf_middleware');
const date_add_minutes = require('@vbarbarosh/node-helpers/src/date_add_minutes');
const db = require('../../db');
const has_other_way_in = require('../helpers/has_other_way_in');
const insert_auth_event = require('../helpers/insert_auth_event');
const is_code_budget_spent = require('../helpers/is_code_budget_spent');
const make_rate_limit_middleware = require('../helpers/middleware/make_rate_limit_middleware');
const random_hex = require('@vbarbarosh/node-helpers/src/random_hex');
const redirect = require('../helpers/redirect');
const release_pending_email = require('../helpers/release_pending_email');
const resend_wait_rows = require('../helpers/resend_wait_rows');
const revoke_pending_tokens = require('../helpers/revoke_pending_tokens');
const save_session = require('../helpers/session/save_session');
const spend_attempt = require('../helpers/spend_attempt');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const user_uploads_remove = require('../helpers/user_uploads_remove');

const SECOND = 1000;
const MINUTE = 60*SECOND;

// Per client IP, as every other letter: the address may be a stranger's, and
// the minute between two letters alone let one computer mail it 60 an hour.
const email_verify_request_limiter = make_rate_limit_middleware(5, 60*MINUTE);

// The mailed link opens a page; only its button acts, so a mail scanner's GET
// changes nothing (AW-11).
const routes = [
    {prepend: [csrf_middleware], routes: [
        {req: `POST ${config.pages.email_verify_confirm}/open`, fn: email_verify_open_post},
    ]},
    {req: `GET ${config.pages.email_verify_confirm}/open`, fn: email_verify_open_get},
    {prepend: [auth_middleware, csrf_middleware], routes: [
        {req: 'POST /auth/email-verify/request', prepend: [email_verify_request_limiter], fn: email_verify_request_post},
        {req: 'POST /auth/email-verify/confirm', fn: email_verify_confirm_post},
    ]},
];

// POST /auth/email-verify/request
async function email_verify_request_post(req, res)
{
    const user_id = req.session.user_id;

    const ident = await db('user_identities').where({user_id, type: const_user_identity.email}).whereNull('verified_at').first();
    if (!ident) {
        if (await heal_verified_session(req, user_id)) {
            return redirect(req, res, config.pages.profile);
        }
        await insert_auth_event({
            req,
            event_type: const_auth_event.email_verification_requested,
            event_status: const_auth_event_status.noop,
            custom: {reason: 'no_unverified_email'},
        });
        // No address at all (a username sign-up, or an account from before
        // the email flow): the way through is adding one.
        throw new AccountHasNoEmail();
    }

    const email_normalized = ident.value_normalized;

    // Rate-limit: prevent spamming
    const wait_ms = config.confirm_email.resend_cooldown_seconds*SECOND;
    if (await resend_wait_rows('email_verify_tokens', {email_normalized}, wait_ms).first('id')) {
        await insert_resend_in_wait_event(req, ident);
        throw new TooManyRequests('Verification email already sent, please wait');
    }

    const now = new Date();
    const {token, code} = await create_email_verify_token(user_id, email_normalized, now);
    const token_hash = crypto_hash_sha256(token).toString('base64url');
    if (!await claim_resend_wait('email_verify_tokens', {token_hash}, {email_normalized}, wait_ms)) {
        await insert_resend_in_wait_event(req, ident);
        throw new TooManyRequests('Verification email already sent, please wait');
    }

    await complete_email_verify_request(req, res, user_id, ident, token, code);
}

async function insert_resend_in_wait_event(req, ident)
{
    await insert_auth_event({
        req,
        ident,
        event_type: const_auth_event.email_verification_requested,
        event_status: const_auth_event_status.noop,
        custom: {reason: 'verification_email_already_sent'},
    });
}

// GET /auth/email-verify/confirm/open (query)
// Would the link confirm the address now? The page asks before it draws its
// button; this changes nothing (UIM-14).
async function email_verify_open_get(req, res)
{
    const {error, record} = await find_email_verify_to_open(req.query.token, new Date());
    if (error) {
        res.send({error, email: null});
        return;
    }

    const ident = await db('user_identities')
        .where({user_id: record.user_id, type: const_user_identity.email, value_normalized: record.email_normalized})
        .first();
    const email = ident ? ident.value : null;
    const elsewhere = (req.session?.user_id !== record.user_id);
    // An address confirmed since the link was mailed, by a newer mail's code
    // say, is a way in itself: its account is not handed over, and "Not my
    // account" cannot free it (AW-135).
    const confirmed = Boolean(ident?.verified_at);
    if (elsewhere && (confirmed || await is_account_kept(record))) {
        res.send({error: 'Sign in to confirm this address', email, sign_in: true, not_mine: !confirmed});
        return;
    }
    // Pressed here, the button hands the account over (AW-25); the page says
    // so before it is pressed (AW-79).
    res.send({error: null, email, handover: elsewhere});
}

// Whether the account stays its owner's when its link is opened elsewhere:
// it has another way in, a provider or a confirmed address, which a handover
// would leave open; or it had its username before the address was added, and
// an owner who mistyped it lost the account to whoever reads that mailbox
// (AW-180). A username given together with the address, at sign-up, vouches
// for nobody.
async function is_account_kept({user_id, email_normalized})
{
    if (await has_other_way_in({user_id, email_normalized})) {
        return true;
    }
    const address = await db('user_identities').where({user_id, type: const_user_identity.email, value_normalized: email_normalized}).first();
    const username = await db('user_identities').where({user_id, type: const_user_identity.username}).first();
    return Boolean(address && username && (username.created_at < address.created_at));
}

// POST /auth/email-verify/confirm/open (body)
async function email_verify_open_post(req, res)
{
    const now = new Date();
    const {error, record} = await find_email_verify_to_open(req.body.token, now);
    if (error) {
        throw new Unauthorized(error);
    }

    // The link proves who reads the mailbox, not who signed up (AW-25). Opened
    // outside the account's own browser, it hands over an account whose only
    // way in is its password: every session and the old password go. Another
    // account waits for the link in a browser signed in to it
    // (is_account_kept).
    const user_id = record.user_id;
    const {user_id: user_id_signed_in = null} = req.session ?? {};
    const elsewhere = (user_id_signed_in !== user_id);
    if (elsewhere && await is_account_kept(record) && req.body.not_mine) {
        // "Not my account": whoever reads the mailbox says the account that
        // added the address is someone else's, so the address leaves it and
        // is free to sign up with (AW-82). The link is spent with the
        // release, or not at all: one that fails is opened again (AW-125).
        const user_removed = await db.transaction(async function () {
            if (!await consume_one_time_token('email_verify_tokens', record.id, now)) {
                throw new Unauthorized('Invalid or expired verification link');
            }
            return release_pending_email(req, record.email_normalized, {user_id: user_id_signed_in, proof: true, not_mine: true, now});
        });
        await user_uploads_remove(user_removed);
        res.redirect(config.pages.sign_up);
        return;
    }
    // An address confirmed since the link was mailed is a way in itself: its
    // account waits for the link in its own browser too (AW-135).
    const confirmed = await db('user_identities')
        .where({user_id, type: const_user_identity.email, value_normalized: record.email_normalized})
        .whereNotNull('verified_at')
        .first('id');
    if (elsewhere && (confirmed || await is_account_kept(record))) {
        // A way on, not an error, so it is not thrown: the person signs in,
        // this notice over the sign-in page, and comes back to this link
        // after. Thrown, the handler would send them away from the link, and
        // Sentry would hear of every such visit.
        req.session.error = 'Sign in to confirm this address';
        await save_session(req);
        res.redirect(urlmod(config.pages.sign_in, {return: urlmod(config.pages.email_verify_confirm, {token: req.body.token})}));
        return;
    }
    const new_owner = elsewhere;
    const reset_token = random_hex();

    await db.transaction(async function () {
        if (!await consume_one_time_token('email_verify_tokens', record.id, now)) {
            throw new Unauthorized('Invalid or expired verification link');
        }
        await db('user_identities')
            .where({
                user_id,
                type: const_user_identity.email,
                value_normalized: record.email_normalized,
            })
            .whereNull('verified_at')
            .update({verified_at: now, updated_at: now});
        await assign_primary_email(user_id);
        if (new_owner) {
            await db('users').where({id: user_id}).update({password_hash: null, updated_at: now});
            await revoke_pending_tokens(user_id);
            await db('sessions').where({user_id}).del();
            await db('personal_access_tokens').where({user_id}).whereNull('revoked_at').update({revoked_at: now, updated_at: now});
            await db('password_reset_tokens').insert({
                user_id,
                token_hash: crypto_hash_sha256(reset_token).toString('base64url'),
                created_at: now,
                updated_at: now,
                expires_at: date_add_minutes(new Date(now), 10),
            });
        }
    });

    const ident = await db('user_identities').where({user_id, type: const_user_identity.email, value_normalized: record.email_normalized}).first();

    if (new_owner) {
        // Against the account handed over: this browser has no session of
        // it, and the event fell to no account, so the account's history
        // never showed it changed hands.
        await insert_auth_event({req, user: {id: user_id}, ident, event_type: const_auth_event.email_verified, custom: {new_owner: true}});
        res.redirect(urlmod(config.pages.password_reset_confirm, {token: reset_token}));
        return;
    }

    await complete_email_verify_confirm(req, res, ident);
}

// POST /auth/email-verify/confirm
async function email_verify_confirm_post(req, res)
{
    if (config.confirm_email.mode === 'link') {
        throw new Forbidden('Email verification code is disabled');
    }

    const {code} = req.body;
    if (!code) {
        throw new BadRequest('Missing code');
    }

    const user_id = req.session.user_id;
    const ident = await db('user_identities').where({user_id, type: const_user_identity.email}).whereNull('verified_at').first();
    if (!ident) {
        // Verified by its link meanwhile: the code has nothing left to do,
        // and the page says what a right code would have said.
        if (await heal_verified_session(req, user_id)) {
            return redirect(req, res, config.pages.email_verify_success);
        }
        throw new AccountHasNoEmail();
    }

    const now = new Date();
    const wrong_codes = req.app.locals.wrong_codes;
    if (wrong_codes.is_blocked(req.ip) || await is_code_budget_spent(const_auth_event.email_verified, ident.value_normalized, now)) {
        throw new TooManyAttempts();
    }

    const record = await db('email_verify_tokens')
        .where({
            user_id,
            email_normalized: ident.value_normalized,
        })
        .whereNull('used_at')
        .where('expires_at', '>', now)
        .orderBy('id', 'desc')
        .first();
    if (!record?.code_hash || !await spend_attempt('email_verify_tokens', record.id, config.confirm_email.max_attempts, now) || !await bcrypt.compare(code, record.code_hash)) {
        wrong_codes.record_failure(req.ip);
        // A guess at a code that was sent counts against the address.
        if (record?.code_hash) {
            await insert_auth_event({req, ident, event_type: const_auth_event.email_verified, event_status: const_auth_event_status.failure, custom: {reason: 'wrong_code'}});
        }
        throw new Unauthorized('Invalid or expired verification code');
    }

    await db.transaction(async function () {
        if (!await consume_one_time_token('email_verify_tokens', record.id, now)) {
            throw new Unauthorized('Invalid or expired verification code');
        }
        await db('user_identities')
            .where({
                user_id,
                type: const_user_identity.email,
                value_normalized: ident.value_normalized,
            })
            .whereNull('verified_at')
            .update({verified_at: now, updated_at: now});
        await assign_primary_email(user_id);
    });

    const fresh_ident = await db('user_identities').where({id: ident.id}).first();
    await complete_email_verify_confirm(req, res, fresh_ident);
}

async function find_email_verify_to_open(token, now)
{
    // Code mode mails no link: one a template prints anyway, or one read
    // anywhere else, confirms nothing, as the magic link's (AW-93).
    if (config.confirm_email.mode === 'code') {
        return {error: 'Email verification link is disabled', record: null};
    }
    if ((typeof token !== 'string') || !token) {
        return {error: 'Missing token', record: null};
    }

    const record = await db('email_verify_tokens')
        .whereNull('used_at')
        .where('token_hash', crypto_hash_sha256(token).toString('base64url'))
        .where('expires_at', '>', now)
        .first();
    if (!record) {
        return {error: 'Invalid or expired verification link', record: null};
    }
    // An address that left the account takes its links along, one that was
    // being mailed at that moment too: opened elsewhere, it would hand the
    // account over to whoever reads a mailbox it no longer names.
    const ident = await db('user_identities')
        .where({user_id: record.user_id, type: const_user_identity.email, value_normalized: record.email_normalized})
        .first('id');
    if (!ident) {
        return {error: 'Invalid or expired verification link', record: null};
    }
    return {error: null, record};
}

// No address waits to be verified, and one is verified: it was verified in
// another session, and this session's copy is stale. The copy is healed, so
// the person is sent on rather than shown an error. Returns the verified
// address, or nothing when the account has none.
async function heal_verified_session(req, user_id)
{
    const verified = await db('user_identities').where({user_id, type: const_user_identity.email}).whereNotNull('verified_at').first();
    if (verified) {
        req.session.email = verified.value;
        req.session.email_verified_at = new Date(verified.verified_at).toJSON();
        delete req.session.error;
        await save_session(req);
    }
    return verified;
}

module.exports = routes;

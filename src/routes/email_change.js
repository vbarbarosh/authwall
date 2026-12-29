const AccountHasNoEmail = require('../helpers/errors/classes/AccountHasNoEmail');
const AccountWouldBeRemoved = require('../helpers/errors/classes/AccountWouldBeRemoved');
const BadRequest = require('../helpers/errors/classes/BadRequest');
const Conflict = require('../helpers/errors/classes/Conflict');
const TooManyRequests = require('../helpers/errors/classes/TooManyRequests');
const Unauthorized = require('../helpers/errors/classes/Unauthorized');
const assign_primary_email = require('../helpers/assign_primary_email');
const auth_middleware = require('../helpers/middleware/auth_middleware');
const authorize_email = require('../helpers/authorize_email');
const claim_resend_wait = require('../helpers/claim_resend_wait');
const complete_email_change_confirm = require('../actions/complete_email_change_confirm');
const complete_email_change_request = require('../actions/complete_email_change_request');
const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_auth_event_status = require('../helpers/const/const_auth_event_status');
const const_email = require('../helpers/const/const_email');
const const_user_identity = require('../helpers/const/const_user_identity');
const consume_one_time_token = require('../helpers/consume_one_time_token');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const csrf_middleware = require('../helpers/middleware/csrf_middleware');
const date_add_minutes = require('@vbarbarosh/node-helpers/src/date_add_minutes');
const db = require('../../db');
const insert_auth_event = require('../helpers/insert_auth_event');
const is_deadlock = require('../helpers/is_deadlock');
const is_unique_violation = require('../helpers/is_unique_violation');
const make_rate_limit_middleware = require('../helpers/middleware/make_rate_limit_middleware');
const normalize_email = require('../helpers/normalize/normalize_email');
const pending_email_find_to_release = require('../helpers/pending_email_find_to_release');
const random_hex = require('@vbarbarosh/node-helpers/src/random_hex');
const random_uid_user_identity = require('../helpers/random/random_uid_user_identity');
const redirect = require('../helpers/redirect');
const release_pending_email = require('../helpers/release_pending_email');
const require_confirmation = require('../helpers/require_confirmation');
const resend_wait_rows = require('../helpers/resend_wait_rows');
const revoke_pending_tokens = require('../helpers/revoke_pending_tokens');
const send_email_or_remove_row = require('../helpers/send_email_or_remove_row');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const user_uploads_remove = require('../helpers/user_uploads_remove');

const ERROR_CHANGE_WOULD_REMOVE_ACCOUNT = 'An account already uses this address and never confirmed it. Yours? Sign in to it with its password. Not yours? Change anyway: that one is removed.';
const SECOND = 1000;
const MINUTE = 60*SECOND;

// Every call sends a confirmation to an address the caller typed in.
const email_change_limiter = make_rate_limit_middleware(5, 60*MINUTE);

// A mailed link opens a page; only its button acts, so a mail scanner's GET
// changes nothing (AW-78).
const routes = [
    {prepend: [csrf_middleware], routes: [
        {req: `POST ${config.pages.email_change_approve}/open`, fn: email_change_approve_open_post},
        {req: `POST ${config.pages.email_change_confirm}/open`, fn: email_change_confirm_open_post},
    ]},
    {req: `GET ${config.pages.email_change_approve}/open`, fn: email_change_approve_open_get},
    {req: `GET ${config.pages.email_change_confirm}/open`, fn: email_change_confirm_open_get},
    {prepend: [auth_middleware, csrf_middleware], routes: [
        {req: `POST ${config.pages.email_change_request}`, prepend: [email_change_limiter], fn: email_change_request_post},
    ]},
];

// POST /auth/email-change/request
async function email_change_request_post(req, res)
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

    // A pending address that yields to this change is not in its way, and
    // stays where it is: the change takes it when its link is opened
    // (email_change_confirm_open_post), a request alone takes nothing (AW-125).
    const ident = await db('user_identities').where({type: const_user_identity.email, value_normalized: email_normalized}).first();
    if (ident && !await pending_email_find_to_release(email_normalized, {user_id: req.session.user_id})) {
        await insert_auth_event({
            req,
            ident,
            event_type: const_auth_event.email_change_requested,
            event_status: const_auth_event_status.failure,
            custom: {reason: 'email_already_registered'},
        });
        throw new Conflict('Email already registered');
    }

    const user_id = req.session.user_id;
    const current_email_ident = await db('user_identities').where({user_id, type: const_user_identity.email}).first();
    if (!current_email_ident) {
        throw new AccountHasNoEmail();
    }

    // The current primary approves a move away from it. An account without a
    // primary has no one to ask, so the owner confirms it is them first.
    const primary = await db('user_identities').where({user_id, type: const_user_identity.email}).whereNotNull('primary_at').first();
    // This change's ask, left from before the account had a primary, waits
    // for nothing now: the page would show it in place of this answer. The
    // ask of another action stays, for the tab where it waits.
    if (primary && (req.session.confirmation?.reason === 'email_change')) {
        delete req.session.confirmation;
    }

    // Rate-limit: prevent spamming. Told before the owner is asked to confirm
    // it is them: a confirmation spent on a change told to wait was asked
    // again once the minute was over.
    if (await resend_wait_rows('email_change_tokens', {email_normalized}, MINUTE).first('id')) {
        await insert_change_in_wait_event(req, email, email_normalized);
        throw new TooManyRequests('Email change already requested, please wait');
    }
    if (!primary) {
        await require_confirmation(req, {reason: 'email_change', next: config.pages.email_change_request, message: 'Confirm it is you before changing your email', email: String(email).trim(), request_key: email_normalized});
    }

    // With a primary, the new address gets its link only once the primary
    // approves (email_change_approve_open_post); the token stored here is
    // never sent.
    const token = random_hex();
    const approve_token = primary ? random_hex() : null;
    const now = new Date();
    const token_hash = crypto_hash_sha256(token).toString('base64url');
    await db('email_change_tokens').insert({
        user_id,
        email,
        email_normalized,
        token_hash,
        approve_token_hash: approve_token && crypto_hash_sha256(approve_token).toString('base64url'),
        approved_at: primary ? null : now,
        created_at: now,
        updated_at: now,
        expires_at: date_add_minutes(new Date(now), 30),
    });
    const id = await claim_resend_wait('email_change_tokens', {token_hash}, {email_normalized}, MINUTE);
    if (!id) {
        await insert_change_in_wait_event(req, email, email_normalized);
        throw new TooManyRequests('Email change already requested, please wait');
    }

    // The change asked last is the one meant: an earlier one still in
    // flight, to a mistyped address say, ends here, its approval and its
    // link refused. A change has no other way to be taken back. Marked used,
    // not deleted: the rows hold the wait before an address is asked again.
    // Those written before it alone: two changes asked at the same moment,
    // to two addresses, would end each other.
    await db('email_change_tokens').where({user_id}).where('id', '<', id).whereNull('used_at').update({used_at: now, updated_at: now});

    await insert_auth_event({
        req,
        ident: {type: const_user_identity.email, value: email, value_normalized: email_normalized},
        event_type: const_auth_event.email_change_requested,
        custom: {new_email: email, approval: primary ? 'primary' : 'confirmed'},
    });

    if (!primary) {
        await complete_email_change_request(req, res, user_id, email, token);
        return;
    }

    // An approval that failed to leave holds no wait: the change is asked
    // again at once.
    const user = await db('users').where({id: user_id}).first();
    const mail = {
        name: const_email.email_change_approve,
        to: {name: user.display_name, email: primary.value},
        placeholders: {
            display_name: user.display_name,
            new_email: email,
            approve_link: config.public_url + urlmod(config.pages.email_change_approve, {token: approve_token}),
            expires_minutes: 30,
            token: approve_token,
        },
    };
    await send_email_or_remove_row(mail, 'email_change_tokens', {approve_token_hash: crypto_hash_sha256(approve_token).toString('base64url')});
    redirect(req, res, config.pages.email_change_approval_notice);
}

async function insert_change_in_wait_event(req, email, email_normalized)
{
    await insert_auth_event({
        req,
        ident: {type: const_user_identity.email, value: email, value_normalized: email_normalized},
        event_type: const_auth_event.email_change_requested,
        event_status: const_auth_event_status.noop,
        custom: {reason: 'email_changed_already_requested'},
    });
}

// GET /auth/email-change/approve/open (query)
// Would the approval go through now, and to which address? The page asks before
// it draws its button; this changes nothing (UIM-14).
async function email_change_approve_open_get(req, res)
{
    const {error, email_change} = await find_email_change_to_approve(req.query.token, new Date());
    res.send({error, email: email_change ? email_change.email : null});
}

// POST /auth/email-change/approve/open (body)
// The button of the link mailed to the current primary.
async function email_change_approve_open_post(req, res)
{
    const now = new Date();
    const {error, email_change} = await find_email_change_to_approve(req.body.token, now);
    if (error) {
        throw new Unauthorized(error);
    }

    // Only now does the new address get a link, with a window of its own.
    const confirm_token = random_hex();
    const approved = await db('email_change_tokens')
        .where({id: email_change.id})
        .whereNull('approved_at')
        .update({
            approved_at: now,
            token_hash: crypto_hash_sha256(confirm_token).toString('base64url'),
            expires_at: date_add_minutes(new Date(now), 30),
            updated_at: now,
        });
    if (approved !== 1) {
        throw new Unauthorized('Invalid or expired approval link');
    }

    await insert_auth_event({
        req,
        user: {id: email_change.user_id},
        ident: {type: const_user_identity.email, value: email_change.email, value_normalized: email_change.email_normalized},
        event_type: const_auth_event.email_change_approved,
    });
    const before_approval = {token_hash: email_change.token_hash, approved_at: null, expires_at: email_change.expires_at};
    await complete_email_change_request(req, res, email_change.user_id, email_change.email, confirm_token, before_approval);
}

// GET /auth/email-change/confirm/open (query)
// Would the change go through now? The page asks before it draws its button;
// this changes nothing (UIM-14).
async function email_change_confirm_open_get(req, res)
{
    const now = new Date();
    const {error, email_change} = await find_email_change_to_confirm(req.query.token, now);
    // The page asks whose the account is before a button can remove it.
    if (email_change && await is_account_removed_on_change(email_change, now)) {
        res.send({error: ERROR_CHANGE_WOULD_REMOVE_ACCOUNT, email: email_change.email, not_mine: true});
        return;
    }
    res.send({error, email: email_change ? email_change.email : null});
}

// POST /auth/email-change/confirm/open (body)
async function email_change_confirm_open_post(req, res)
{
    const now = new Date();
    const {error, email_change} = await find_email_change_to_confirm(req.body.token, now);
    if (error) {
        throw new Unauthorized(error);
    }

    // The change replaces the primary; an account without one, its only address.
    const ident = await db('user_identities')
        .where({user_id: email_change.user_id, type: const_user_identity.email})
        .orderByRaw('primary_at IS NULL')
        .orderBy('id')
        .first();
    if (!ident) {
        throw new AccountHasNoEmail();
    }

    // The new address may have been taken since the request, and the insert
    // below failed on it, "An error occurred". An unproven claim yields to
    // this link's proof of the mailbox as it yields to every other proof
    // (release_pending_email, AW-25); one that does not, and a confirmed
    // address, are told in words, the link left unspent. A claim whose
    // account would go with it is asked about first, and goes on the
    // person's "not my account" alone.
    const not_mine = Boolean(req.body.not_mine);
    if (!not_mine && await is_account_removed_on_change(email_change, now)) {
        throw new AccountWouldBeRemoved(ERROR_CHANGE_WOULD_REMOVE_ACCOUNT);
    }

    let user_removed;
    try {
        user_removed = await email_change_commit_past_deadlock(req, email_change, ident, {not_mine, now});
    }
    catch (error) {
        // The same link opened a moment before in another browser, or the
        // address taken by another account's change: the answer is the one
        // it would get second, the link left unspent.
        if (!is_unique_violation(error)) {
            throw error;
        }
        const again = await find_email_change_to_confirm(req.body.token, now);
        if (again.error) {
            throw new Unauthorized(again.error);
        }
        await assert_email_change_unheld(email_change);
        throw error;
    }
    await user_uploads_remove(user_removed);
    // After the commit, as a password change: the notice to the old address
    // neither holds the transaction open while it is delivered nor undoes the
    // change when it fails, and the browser is told of a change made (M-06).
    await complete_email_change_confirm(req, res, email_change.user_id, ident, email_change.email);
}

// Whether confirming this change would remove an account: the one that
// holds the new address unconfirmed and has nothing else to sign in with.
// It may be the person's own. Asked only of who holds the link, mailed to
// that address.
async function is_account_removed_on_change(email_change, now)
{
    const pending_email = await pending_email_find_to_release(email_change.email_normalized, {user_id: email_change.user_id, proof: true, now});
    return Boolean(pending_email?.removes_account);
}

// Another account's address, confirmed or still pending, is not taken.
async function assert_email_change_unheld(email_change)
{
    const holder = await db('user_identities')
        .where({type: const_user_identity.email, value_normalized: email_change.email_normalized})
        .whereNot({user_id: email_change.user_id})
        .first();
    if (holder?.verified_at) {
        throw new Conflict('An account already uses this address');
    }
    if (holder) {
        throw new Conflict('Another account is still confirming this address: try again later');
    }
}

// MySQL 5.7 answers two changes to one address confirmed at once with a
// deadlock, where the others stop the second with the unique index. The one
// rolled back runs once more: it waits for the other, and meets its address.
async function email_change_commit_past_deadlock(req, email_change, ident, {not_mine, now})
{
    try {
        return await email_change_commit(req, email_change, ident, {not_mine, now});
    }
    catch (error) {
        if (!is_deadlock(error)) {
            throw error;
        }
        return email_change_commit(req, email_change, ident, {not_mine, now});
    }
}

// The link spent, the address let go by an account that holds it pending,
// and the address swapped, in one transaction: a change refused or failing
// on the way takes nothing from that account (AW-125). The account the
// release removed, or null.
async function email_change_commit(req, email_change, ident, {not_mine, now})
{
    return db.transaction(async function () {
        // Spent only if nothing ended it since it was read: a recovery that
        // landed in between ended the link, and the change with it (AW-71).
        if (!await consume_one_time_token('email_change_tokens', email_change.id, now)) {
            throw new Unauthorized('Invalid or expired email change link');
        }
        const user_removed = await release_pending_email(req, email_change.email_normalized, {user_id: email_change.user_id, proof: true, keep_account: !not_mine, now});
        await assert_email_change_unheld(email_change);

        await db('user_identities').where({id: ident.id}).del();

        // A reset link was delivered to the old address, and that address is
        // no longer the account's: whoever reads its mailbox now must not be
        // able to finish a recovery it started, nor a sibling change link
        // undo this one.
        await revoke_pending_tokens(email_change.user_id);

        await db('user_identities').insert({
            uid: random_uid_user_identity(),
            user_id: email_change.user_id,
            type: const_user_identity.email,
            value: email_change.email,
            value_normalized: email_change.email_normalized,
            created_at: now,
            updated_at: now,
            verified_at: now,
            // The address it replaces stays primary under its new value.
            primary_at: ident.primary_at,
        });
        await assign_primary_email(email_change.user_id);
        return user_removed;
    });
}

async function find_email_change_to_approve(token, now)
{
    if ((typeof token !== 'string') || !token) {
        return {error: 'Missing token', email_change: null};
    }

    const email_change = await db('email_change_tokens')
        .whereNull('used_at')
        .whereNull('approved_at')
        .where('approve_token_hash', crypto_hash_sha256(token).toString('base64url'))
        .where('expires_at', '>=', now)
        .first();
    if (!email_change) {
        return {error: 'Invalid or expired approval link', email_change: null};
    }
    return {error: null, email_change};
}

async function find_email_change_to_confirm(token, now)
{
    if ((typeof token !== 'string') || !token) {
        return {error: 'Missing token', email_change: null};
    }

    const email_change = await db('email_change_tokens')
        .whereNull('used_at')
        .whereNotNull('approved_at')
        .where('token_hash', crypto_hash_sha256(token).toString('base64url'))
        .where('expires_at', '>=', now)
        .first();
    if (!email_change) {
        return {error: 'Invalid or expired email change link', email_change: null};
    }
    return {error: null, email_change};
}

module.exports = routes;

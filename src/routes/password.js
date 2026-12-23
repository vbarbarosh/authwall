const BadRequest = require('../helpers/errors/classes/BadRequest');
const Conflict = require('../helpers/errors/classes/Conflict');
const Forbidden = require('../helpers/errors/classes/Forbidden');
const TooManyRequests = require('../helpers/errors/classes/TooManyRequests');
const Unauthorized = require('../helpers/errors/classes/Unauthorized');
const UserNotFound = require('../helpers/errors/classes/UserNotFound');
const account_email_refusal = require('../helpers/account_email_refusal');
const assert_password_fits_bcrypt = require('../helpers/assert/assert_password_fits_bcrypt');
const assert_password_valid = require('../helpers/assert/assert_password_valid');
const assert_sign_up_enabled = require('../helpers/assert/assert_sign_up_enabled');
const auth_middleware = require('../helpers/middleware/auth_middleware');
const authorize_email = require('../helpers/authorize_email');
const bcrypt = require('bcrypt');
const complete_password_change = require('../actions/complete_password_change');
const complete_password_reset_confirm = require('../actions/complete_password_reset_confirm');
const complete_password_reset_request = require('../actions/complete_password_reset_request');
const complete_sign_in = require('../actions/complete_sign_in');
const complete_sign_up = require('../actions/complete_sign_up');
const config = require('../../config');
const confirmation_digest = require('../helpers/confirmation_digest');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_auth_event_status = require('../helpers/const/const_auth_event_status');
const const_user_identity = require('../helpers/const/const_user_identity');
const consume_one_time_token = require('../helpers/consume_one_time_token');
const create_email_verify_token = require('../helpers/create_email_verify_token');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const csrf_middleware = require('../helpers/middleware/csrf_middleware');
const db = require('../../db');
const has_email_access_rules = require('../helpers/has_email_access_rules');
const insert_auth_event = require('../helpers/insert_auth_event');
const is_password_reset_mail_recent = require('../helpers/is_password_reset_mail_recent');
const is_sign_up_mail_recent = require('../helpers/is_sign_up_mail_recent');
const is_unique_violation = require('../helpers/is_unique_violation');
const make_rate_limit_middleware = require('../helpers/middleware/rate_limit_middleware');
const name_normalized_find = require('../helpers/name_normalized_find');
const normalize_email = require('../helpers/normalize/normalize_email');
const normalize_username = require('../helpers/normalize/normalize_username');
const password_compare = require('../helpers/password_compare');
const password_try_fail = require('../helpers/password_try_fail');
const password_try_release = require('../helpers/password_try_release');
const password_try_reserve = require('../helpers/password_try_reserve');
const pending_email_find_to_release = require('../helpers/pending_email_find_to_release');
const plural = require('@vbarbarosh/node-helpers/src/plural');
const random_hex = require('@vbarbarosh/node-helpers/src/random_hex');
const random_uid_user_identity = require('../helpers/random/random_uid_user_identity');
const redirect = require('../helpers/redirect');
const release_confirmation_try = require('../helpers/release_confirmation_try');
const release_pending_email = require('../helpers/release_pending_email');
const require_confirmation = require('../helpers/require_confirmation');
const reserve_confirmation_try = require('../helpers/reserve_confirmation_try');
const restart_session = require('../helpers/session/restart_session');
const revoke_pending_tokens = require('../helpers/revoke_pending_tokens');
const user_uploads_remove = require('../helpers/user_uploads_remove');
const users_create = require('../helpers/models/users_create');
const users_password_reset = require('../helpers/models/users_password_reset');

const SECOND = 1000;
const MINUTE = 60*SECOND;

const sign_in_limiter = make_rate_limit_middleware(10, 15*MINUTE);
const sign_up_limiter = make_rate_limit_middleware(5, 60*MINUTE);
const password_reset_limiter = make_rate_limit_middleware(5, 60*MINUTE);

const routes = [
    {prepend: [csrf_middleware], routes: [
        {req: 'POST /auth/sign-in', prepend: [sign_in_limiter], fn: sign_in_post},
        {req: 'POST /auth/sign-up', prepend: [sign_up_limiter], fn: sign_up_post},
        {req: 'POST /auth/password-reset/request', prepend: [password_reset_limiter], fn: password_reset_request_post},
        {req: 'POST /auth/password-reset/confirm', fn: password_reset_confirm_post},
    ]},
    {req: `GET ${config.pages.password_reset_confirm}/open`, fn: password_reset_open_get},
    {prepend: [auth_middleware], routes: [
        // {req: 'GET /auth/change-password', fn: change_password_get},
        {prepend: [csrf_middleware], routes: [
            {req: 'POST /auth/change-password', fn: change_password_post},
        ]},
    ]},
];

// POST /auth/sign-in
async function sign_in_post(req, res)
{
    const {username, password} = req.body;

    if (!username || !password) {
        throw new BadRequest('Missing fields');
    }

    const is_email = username.includes('@');
    const ident_unsafe = {
        type: is_email ? const_user_identity.email : const_user_identity.username,
        value: username,
        value_normalized: null,
    };
    let ident;
    if (is_email) {
        const email_normalized = normalize_email(username);
        ident_unsafe.value_normalized = email_normalized;
        if (!config.flows.password.allow_email) {
            await insert_auth_event_sign_in_failure({req, ident: ident_unsafe, custom: {reason: 'flows_password_allow_email_disabled'}});
            throw new Unauthorized('Invalid username or password');
        }
        if (!email_normalized) {
            await insert_auth_event_sign_in_failure({req, ident: ident_unsafe, custom: {reason: 'invalid_email'}});
            throw new Unauthorized('Invalid username or password');
        }
        await authorize_email(email_normalized);
        ident = await db('user_identities').where({type: const_user_identity.email, value_normalized: await name_normalized_find(const_user_identity.email, username)}).first();
    }
    else {
        const username_normalized = normalize_username(username);
        ident_unsafe.value_normalized = username_normalized;
        if (!config.flows.password.allow_username) {
            await insert_auth_event_sign_in_failure({req, ident: ident_unsafe, custom: {reason: 'flows_password_allow_username_disabled'}});
            throw new Unauthorized('Invalid username or password');
        }
        if (!username_normalized) {
            await insert_auth_event_sign_in_failure({req, ident: ident_unsafe, custom: {reason: 'invalid_username'}});
            throw new Unauthorized('Invalid username or password');
        }
        ident = await db('user_identities').where({type: const_user_identity.username, value_normalized: await name_normalized_find(const_user_identity.username, username)}).first();
    }

    // Ten passwords an hour for the name typed, from any address (AW-07).
    const tried = await password_try_reserve(req, ident_unsafe, ident);

    const user = ident ? await db('users').where({id: ident.user_id}).first() : null;

    // In one time for every name, so that it tells nobody which names have
    // an account (password_compare).
    const ok = await password_compare(password, user?.password_hash ?? null);

    if (!user || !ok) {
        await insert_auth_event_sign_in_failure({req, ident: ident ?? ident_unsafe, custom: {reason: !user ? 'user_not_found' : 'invalid_password'}});
        await password_try_fail(tried);
        throw new Unauthorized('Invalid username or password');
    }

    // The access rules answer as a wrong password does: their refusal comes
    // after the password matched, and naming it would confirm the password to
    // whoever guessed it. The auth event records it.
    const refusal = await account_email_refusal(user);
    if (refusal) {
        await insert_auth_event_sign_in_failure({req, ident, user, custom: refusal});
        await password_try_fail(tried);
        throw new Unauthorized('Invalid username or password');
    }

    // Only now, the access rules passed too: a try given back sooner would
    // tell whoever guessed it that the password was right.
    await password_try_release(tried);
    await complete_sign_in(req, res, user, ident);
}

// POST /auth/sign-up
async function sign_up_post(req, res)
{
    assert_sign_up_enabled();

    const {email, username, password, password_confirm} = req.body;

    if ((!email && !username) || !password) {
        throw new BadRequest('Missing fields');
    }

    if (email && !config.flows.password.allow_email) {
        throw new Forbidden('Email sign-up is disabled');
    }
    if (username && !config.flows.password.allow_username) {
        throw new Forbidden('Username sign-up is disabled');
    }
    if (username && has_email_access_rules()) {
        // Even an accompanying email is unverified at registration. Keep
        // restricted registrations on the configured email/OAuth flows.
        throw new Forbidden('Username sign-up is disabled when email access rules are configured');
    }

    if (password !== password_confirm) {
        throw new BadRequest('Passwords do not match')
    }

    if (password.length < config.flows.password.min_password_length) {
        throw new BadRequest(plural(config.flows.password.min_password_length, 'Password must be at least # character', 'Password must be at least # characters'));
    }
    assert_password_fits_bcrypt(password);

    const email_normalized = normalize_email(email);
    const username_normalized = normalize_username(username);

    if (email && !email_normalized) {
        throw new BadRequest('Invalid email');
    }
    if (username && !username_normalized) {
        throw new BadRequest('Invalid username');
    }

    if (email_normalized) {
        // The access rules first: an address they refuse is refused whether
        // an account holds it or not, and is never looked up (L-02).
        await authorize_email(email_normalized);
        // A pending address that yields to this sign-up is not in its way,
        // and leaves its account only with the account made below (AW-125).
        const email_ident = await db('user_identities').where({type: const_user_identity.email, value_normalized: email_normalized}).first();
        if (email_ident && !await pending_email_find_to_release(email_normalized)) {
            throw new Conflict('Email already exists');
        }
        // The resend cooldown: an account removed and made again must not
        // mail the address more often than a resend would (AW-124).
        if (await is_sign_up_mail_recent(email_normalized)) {
            throw new TooManyRequests('Verification email already sent, please wait');
        }
    }
    if (username_normalized) {
        if (await db('user_identities').where({type: const_user_identity.username, value_normalized: username_normalized}).first()) {
            throw new Conflict('Username already exists');
        }
    }

    const password_hash = await bcrypt.hash(password, config.bcrypt_rounds);
    try {
        const now = new Date();
        let user;
        let ident;
        let user_removed = null;
        await db.transaction(async function () {
            user = await users_create({password_hash});
            // After the transaction's first write: one that reads before
            // it writes cannot wait for SQLite's lock.
            if (email_normalized) {
                user_removed = await release_pending_email(req, email_normalized, {now});
            }
            const insert = [];
            if (email_normalized) {
                insert.push({
                    uid: random_uid_user_identity(),
                    user_id: user.id,
                    type: const_user_identity.email,
                    value: email,
                    value_normalized: email_normalized,
                    created_at: now,
                    updated_at: now,
                    verified_at: null,
                });
            }
            if (username_normalized) {
                insert.push({
                    uid: random_uid_user_identity(),
                    user_id: user.id,
                    type: const_user_identity.username,
                    value: username,
                    value_normalized: username_normalized,
                    created_at: now,
                    updated_at: now,
                    verified_at: now,
                });
            }
            await db('user_identities').insert(insert);
            ident = await db('user_identities').where({uid: insert[0].uid}).first();
        });
        await user_uploads_remove(user_removed);

        // With AUTHWALL_CONFIRM_EMAIL off, the welcome asks to confirm nothing.
        if (!email_normalized || !config.confirm_email.enabled) {
            await complete_sign_up(req, res, user, null, ident, {method: 'signup_form', email, username});
        }
        else {
            const {token, code} = await create_email_verify_token(user.id, email_normalized, now);
            await complete_sign_up(req, res, user, token, ident, {method: 'signup_form', email, username}, code);
        }
    }
    catch (error) {
        if (is_unique_violation(error)) {
            throw new Conflict('Identity already exists')
        }
        throw error;
    }
}

// POST /auth/password-reset/request
async function password_reset_request_post(req, res)
{
    if (!config.mailer.enabled) {
        throw new Forbidden('Password reset is disabled');
    }

    const email = req.body.email;
    if (!email) {
        throw new BadRequest('Missing email');
    }
    const email_normalized = await name_normalized_find(const_user_identity.email, email);
    if (!email_normalized) {
        throw new BadRequest('Invalid email');
    }

    // Only a verified address can receive a reset link: anyone can register
    // anyone's e-mail unverified, and a reset delivered there would let the
    // real owner "recover" an account a stranger controls. Asked again
    // within its minute, it is mailed nothing: the link sent still works.
    // Every address is looked up alike, writes one event, and is answered
    // before a link is made and mailed: an address with an account waited
    // for its mail, a failed one read "An error occurred", and an address
    // with none read the notice at once (AW-10).
    const ident = await db('user_identities').where({type: const_user_identity.email, value_normalized: email_normalized}).first();
    const is_recent = await is_password_reset_mail_recent(email_normalized);
    if (ident?.verified_at && !is_recent) {
        const token = random_hex();
        const event_uid = await insert_auth_event({
            req,
            user: {id: ident.user_id},
            ident,
            event_type: const_auth_event.password_reset_requested,
            custom: {token_hash: crypto_hash_sha256(token).toString('base64url')},
        });
        redirect(req, res, config.pages.password_reset_notice);
        await complete_password_reset_request(ident, token, event_uid);
        return;
    }

    // Never reveal whether email exists

    await insert_auth_event({
        req,
        ident: {
            type: const_user_identity.email,
            value: email,
            value_normalized: email_normalized,
        },
        event_type: const_auth_event.password_reset_requested,
        event_status: const_auth_event_status.noop,
        custom: {reason: password_reset_noop_reason(ident)},
    });

    redirect(req, res, config.pages.password_reset_notice);
}

// GET /auth/password-reset/confirm/open (query)
// Would the link set a new password now? The page asks before it draws its
// form; this changes nothing (UIM-14).
async function password_reset_open_get(req, res)
{
    res.send({error: await password_reset_link_refusal(req.query.token, new Date()), email: null});
}

// Why the reset link sets no password now, or null when it does. A link used,
// past its time or never sent reads alike: which one it is tells nobody here
// anything, and its owner asks for a new one all the same.
async function password_reset_link_refusal(token, now)
{
    if (!config.mailer.enabled) {
        return 'Password reset is disabled';
    }
    if ((typeof token !== 'string') || !token) {
        return 'Missing token';
    }
    const reset = await db('password_reset_tokens')
        .whereNull('used_at')
        .where('token_hash', crypto_hash_sha256(token).toString('base64url'))
        .where('expires_at', '>', now)
        .first('id');
    return reset ? null : 'Invalid or expired reset link';
}

// POST /auth/password-reset/confirm
async function password_reset_confirm_post(req, res)
{
    if (!config.mailer.enabled) {
        throw new Forbidden('Password reset is disabled');
    }

    const {token, password, password_confirm} = req.body;

    if (!token || !password || !password_confirm) {
        throw new BadRequest('Missing fields');
    }

    if (password !== password_confirm) {
        throw new BadRequest('Passwords do not match');
    }

    if (password.length < config.flows.password.min_password_length) {
        throw new BadRequest(plural(config.flows.password.min_password_length, 'Password must be at least # character', 'Password must be at least # characters'));
    }
    assert_password_fits_bcrypt(password);

    const token_hash = crypto_hash_sha256(token).toString('base64url');
    const reset = await db('password_reset_tokens').where({token_hash}).first();
    if (!reset) {
        throw new Unauthorized('Invalid reset token');
    }
    if (reset.used_at) {
        throw new Conflict('Reset token already used');
    }
    if (new Date(reset.expires_at) < new Date()) {
        throw new Unauthorized('Reset token expired');
    }

    // One transaction settles the recovery: the link is claimed, then the new
    // password is written and all that the old one vouched for ends with it
    // (users_password_reset). Of two requests racing on one link only the one
    // that claims it gets to set a password.
    const password_hash = await bcrypt.hash(password, config.bcrypt_rounds);
    await db.transaction(async function () {
        if (!await consume_one_time_token('password_reset_tokens', reset.id)) {
            throw new Conflict('Reset token already used');
        }
        await users_password_reset(req, reset.user_id, password_hash);
    });

    await complete_password_reset_confirm(req, res, reset.user_id, reset.token_hash);
}

// POST /auth/change-password
async function change_password_post(req, res)
{
    const {current_password, password, password_confirm} = req.body;

    const ident = await db('user_identities').where({user_id: req.session.user_id})
        .whereIn('type', [const_user_identity.email, const_user_identity.username])
        .whereNotNull('verified_at')
        .first();
    if (!ident) {
        throw new Forbidden('Cannot set or change password without a verified email or username');
    }

    const user = await db('users').where({id: req.session.user_id}).first();
    if (!user) {
        throw new UserNotFound();
    }

    // A user who signed up through an OAuth provider has no password yet.
    // Setting the first one has nothing to verify against, so current_password
    // is not required — and must not be compared either, since
    // bcrypt.compare(x, null) throws rather than returning false.
    const has_password = user.password_hash !== null;

    if ((has_password && !current_password) || !password || !password_confirm) {
        throw new BadRequest('Missing fields');
    }

    if (password !== password_confirm) {
        throw new BadRequest('Passwords do not match');
    }

    if (password.length < config.flows.password.min_password_length) {
        throw new BadRequest(plural(config.flows.password.min_password_length, 'Password must be at least # character', 'Password must be at least # characters'));
    }
    assert_password_fits_bcrypt(password);

    if (has_password) {
        const tried = await reserve_confirmation_try(req, user.id, 'current_password');
        await assert_password_valid(user, current_password);
        await release_confirmation_try(tried);
    }
    // A first password has no current one to prove the owner (AW-04).
    if (!has_password) {
        await require_confirmation(req, {reason: 'first_password', next: config.pages.profile, message: 'Confirm it is you before setting a password', request_key: confirmation_digest(password)});
    }

    // One transaction, as a reset's: the new password and the end of every
    // credential the old one vouched for, or neither (AW-110).
    const password_hash = await bcrypt.hash(password, config.bcrypt_rounds);
    const written = await db.transaction(async function () {
        const now = new Date();
        // Written over the password that was proven only: a reset or another
        // change committed while this one compared and hashed is not undone.
        if (!await db('users').where({id: user.id, password_hash: user.password_hash}).update({password_hash, updated_at: now})) {
            return false;
        }
        await revoke_pending_tokens(user.id);
        await db('sessions').where({user_id: user.id}).whereNot({uid: req.sessionID}).del();
        await db('personal_access_tokens').where({user_id: user.id}).whereNull('revoked_at').update({revoked_at: now, updated_at: now});
        return true;
    });
    if (!written) {
        await restart_session(req);
        throw new Conflict('The password changed meanwhile: sign in again');
    }

    await complete_password_change(req, res, user.id, {method: 'profile'});
}

// Why a reset asked for was mailed nowhere: for the audit log, never the page.
function password_reset_noop_reason(ident)
{
    if (!ident) {
        return 'email_not_found';
    }
    if (!ident.verified_at) {
        return 'email_not_verified';
    }
    return 'reset_email_already_sent';
}

async function insert_auth_event_sign_in_failure({req, ident, custom, user = null})
{
    await insert_auth_event({
        req,
        user,
        ident,
        event_type: const_auth_event.sign_in,
        event_status: const_auth_event_status.failure,
        custom: {method: 'sign_in_form', ...custom},
    });
}

module.exports = routes;

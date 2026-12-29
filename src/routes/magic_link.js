const AccountWouldBeRemoved = require('../helpers/errors/classes/AccountWouldBeRemoved');
const BadRequest = require('../helpers/errors/classes/BadRequest');
const EmailNotAuthorized = require('../helpers/errors/classes/EmailNotAuthorized');
const Forbidden = require('../helpers/errors/classes/Forbidden');
const TooManyAttempts = require('../helpers/errors/classes/TooManyAttempts');
const Unauthorized = require('../helpers/errors/classes/Unauthorized');
const UserFriendlyError = require('@vbarbarosh/node-helpers/src/errors/UserFriendlyError');
const account_email_refusal = require('../helpers/account_email_refusal');
const assert_sign_up_enabled = require('../helpers/assert/assert_sign_up_enabled');
const assign_primary_email = require('../helpers/assign_primary_email');
const authorize_email = require('../helpers/authorize_email');
const bcrypt = require('bcrypt');
const claim_resend_wait = require('../helpers/claim_resend_wait');
const complete_magic_link_request = require('../actions/complete_magic_link_request');
const complete_sign_in = require('../actions/complete_sign_in');
const complete_sign_up = require('../actions/complete_sign_up');
const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_auth_event_status = require('../helpers/const/const_auth_event_status');
const const_user_identity = require('../helpers/const/const_user_identity');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const csrf_middleware = require('../helpers/middleware/csrf_middleware');
const date_add_minutes = require('@vbarbarosh/node-helpers/src/date_add_minutes');
const db = require('../../db');
const insert_auth_event = require('../helpers/insert_auth_event');
const is_sign_in_code_budget_spent = require('../helpers/is_sign_in_code_budget_spent');
const is_unique_violation = require('../helpers/is_unique_violation');
const make_rate_limit_middleware = require('../helpers/middleware/make_rate_limit_middleware');
const name_normalized_find = require('../helpers/name_normalized_find');
const normalize_email = require('../helpers/normalize/normalize_email');
const pending_email_find_to_release = require('../helpers/pending_email_find_to_release');
const random_code = require('../helpers/random/random_code');
const random_hex = require('@vbarbarosh/node-helpers/src/random_hex');
const random_uid_user_identity = require('../helpers/random/random_uid_user_identity');
const release_pending_email = require('../helpers/release_pending_email');
const resend_wait_rows = require('../helpers/resend_wait_rows');
const save_session = require('../helpers/session/save_session');
const spend_attempt = require('../helpers/spend_attempt');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const user_uploads_remove = require('../helpers/user_uploads_remove');
const users_create = require('../helpers/models/users_create');

const SECOND = 1000;
const MINUTE = 60*SECOND;

const magic_link_limiter = make_rate_limit_middleware(5, 60*MINUTE);

// The mailed link opens a page; only its button acts, so a mail scanner's GET
// changes nothing (AW-11).
const routes = [
    {prepend: [csrf_middleware], routes: [
        {req: 'POST /auth/magic-link/request', prepend: [magic_link_limiter], fn: magic_link_request_post},
        {req: 'POST /auth/magic-link/confirm', fn: magic_link_confirm_post},
        {req: `POST ${config.pages.magic_link_confirm}/open`, fn: magic_link_open_post},
    ]},
    {req: `GET ${config.pages.magic_link_confirm}/open`, fn: magic_link_open_get},
];

// POST /auth/magic-link/request
async function magic_link_request_post(req, res)
{
    const email = req.body.email;
    if (!email) {
        throw new BadRequest('Missing email');
    }

    const email_normalized = await name_normalized_find(const_user_identity.email, email);
    if (!email_normalized) {
        throw new BadRequest('Invalid email');
    }
    await authorize_email(email_normalized);

    // A cooldown must pay the same bcrypt cost as a fresh request, or it
    // reveals recent requests from other browsers. Link mode stores no code
    // to be guessed (AW-26).
    const code = (config.flows.magic_link.mode === 'link') ? null : random_code();
    const code_hash = code ? await bcrypt.hash(code, config.bcrypt_rounds) : null;

    // prevent spamming
    if (await resend_wait_rows('magic_links', {email_normalized}, MINUTE).first('id')) {
        await magic_link_answer_in_wait(req, res, email, email_normalized);
        return;
    }

    const token = random_hex();

    const now = new Date();
    const token_hash = crypto_hash_sha256(token).toString('base64url');
    await db('magic_links').insert({
        email,
        email_normalized,
        code_hash,
        token_hash,
        created_at: now,
        updated_at: now,
        expires_at: date_add_minutes(new Date(), 10),
    });

    const id = await claim_resend_wait('magic_links', {token_hash}, {email_normalized}, MINUTE);
    if (!id) {
        await magic_link_answer_in_wait(req, res, email, email_normalized);
        return;
    }

    // The code is entered only in this browser; a stranger's guesses never reach it (AW-36).
    req.session.magic_link_id = id;
    await save_session(req);

    await complete_magic_link_request(req, res, email, code, token);
}

// Nothing is mailed within the minute of the address's mail, and the browser
// takes the code of that one.
async function magic_link_answer_in_wait(req, res, email, email_normalized)
{
    const magic_link = await resend_wait_rows('magic_links', {email_normalized}, MINUTE).first();
    if (magic_link) {
        await magic_link_code_share(req, magic_link, email);
    }

    // A shared notice explains the cooldown without disclosing whether
    // another browser recently requested this address.
    res.redirect(urlmod(config.pages.magic_link_notice, {email}));
}

// GET /auth/magic-link/confirm/open (query)
// Would the link sign in now? The page asks before it draws its button; this
// changes nothing (UIM-14).
async function magic_link_open_get(req, res)
{
    const now = new Date();
    const {error, magic_link} = await find_magic_link_to_open(req.query.token, now);
    // The page asks whose the account is before a button can remove it.
    if (magic_link && await is_account_removed_on_proof(magic_link, now)) {
        res.send({error: new AccountWouldBeRemoved().message, email: magic_link.email, sign_in: true, not_mine: true});
        return;
    }
    res.send({error, email: magic_link ? magic_link.email : null});
}

// POST /auth/magic-link/confirm/open (body)
async function magic_link_open_post(req, res)
{
    const now = new Date();
    const {error, magic_link} = await find_magic_link_to_open(req.body.token, now);
    if (error) {
        throw new Unauthorized(error);
    }

    await authorize_email(magic_link.email_normalized);

    const not_mine = Boolean(req.body.not_mine);
    if (!not_mine && await is_account_removed_on_proof(magic_link, now)) {
        req.session.ask_not_mine = {href: null};
        throw new AccountWouldBeRemoved();
    }

    // The link proves the mailbox (AW-82).
    const proven = await prove_mailbox(req, magic_link, now, {not_mine});
    if (!proven) {
        throw new Unauthorized('Invalid or expired magic link');
    }
    if (proven.created) {
        await complete_sign_up(req, res, proven.user, null, proven.ident, {method: 'magic_link_by_link'});
    }
    else {
        await complete_sign_in(req, res, proven.user, proven.ident, {method: 'magic_link_by_link'});
    }
}

// POST /auth/magic-link/confirm
async function magic_link_confirm_post(req, res)
{
    if (config.flows.magic_link.mode === 'link') {
        throw new Forbidden('Sign-in by code is disabled');
    }

    const {code} = req.body;
    if (!code) {
        throw new BadRequest('Missing fields');
    }

    // A code page reloaded, or opened in another tab of the browser that
    // asked, knows no address: the code is that browser's (AW-36), and so is
    // the address it was sent to.
    const email = req.body.email || await magic_link_email_of_session(req);
    if (!email) {
        throw new Unauthorized('This browser asked for no code: ask for one here');
    }

    const email_normalized = await name_normalized_find(const_user_identity.email, email);
    if (!email_normalized) {
        throw new BadRequest('Invalid email');
    }
    await authorize_email(email_normalized);

    const now = new Date();
    const wrong_codes = req.app.locals.wrong_codes;
    if (wrong_codes.is_blocked(req.ip) || await is_sign_in_code_budget_spent(req, email_normalized, now)) {
        throw new TooManyAttempts();
    }

    const magic_link = await db('magic_links')
        .where({id: req.session.magic_link_id ?? 0, email_normalized})
        .whereNull('used_at')
        .where('expires_at', '>', now)
        .first();
    // A case- and accent-blind collation (MySQL) can match the row of another
    // address, "alice@acmé.test" for "alice@acme.test"; only an exact one counts.
    // A request made in link mode, before a restart that turned codes on,
    // stored no code: none was sent to be guessed, and none typed is right.
    const found = magic_link?.code_hash && (magic_link.email_normalized === email_normalized);
    if (!found || !await spend_attempt('magic_links', magic_link.id, config.flows.magic_link.max_attempts, now) || !await bcrypt.compare(code, magic_link.code_hash)) {
        wrong_codes.record_failure(req.ip);
        // A guess at a code that was sent counts against the address.
        if (found) {
            await insert_auth_event({req, user: null, ident: {type: const_user_identity.email, value: email, value_normalized: normalize_email(email)}, event_type: const_auth_event.sign_in, event_status: const_auth_event_status.failure, custom: {method: 'magic_link_by_code', reason: 'wrong_code'}});
        }
        throw new Unauthorized('Invalid or expired code');
    }

    const not_mine = Boolean(req.body.not_mine);
    if (!not_mine && await is_account_removed_on_proof(magic_link, now)) {
        // The code was right: its try is given back, for the answer brings
        // the same code again.
        await db('magic_links').where({id: magic_link.id}).update({attempts: db.raw('attempts - 1')});
        req.session.ask_not_mine = {href: null};
        throw new AccountWouldBeRemoved();
    }

    // The code proves the mailbox (AW-82).
    const proven = await prove_mailbox(req, magic_link, now, {not_mine});
    if (!proven) {
        throw new Unauthorized('Invalid or expired code');
    }
    if (proven.created) {
        await complete_sign_up(req, res, proven.user, null, proven.ident, {method: 'magic_link_by_code'});
    }
    else {
        await complete_sign_in(req, res, proven.user, proven.ident, {method: 'magic_link_by_code'});
    }
}

// A browser that asks within the minute of the address's mail is mailed
// nothing, and holds the code of that mail: the code is in the same mailbox.
// Whoever asked first, a stranger who asks every minute so leaves the owner a
// code (AW-138). The browser gets a row of its own, the code's hash copied,
// so another browser's wrong guesses spend none of its tries (AW-36); the
// copy keeps the mail's time, so the wait is not made longer, and its end.
// A code spent, or a mail with no code (link mode), is handed to nobody, and
// a browser that holds the code already keeps the row it holds.
async function magic_link_code_share(req, magic_link, email)
{
    if (!magic_link.code_hash || magic_link.used_at) {
        return;
    }
    const held = await db('magic_links').where({id: req.session.magic_link_id ?? 0}).first('code_hash');
    if (held?.code_hash === magic_link.code_hash) {
        return;
    }
    // A token of its own that is never mailed: the copy is no link.
    const token_hash = crypto_hash_sha256(random_hex()).toString('base64url');
    await db('magic_links').insert({
        email,
        email_normalized: magic_link.email_normalized,
        code_hash: magic_link.code_hash,
        token_hash,
        created_at: magic_link.created_at,
        updated_at: new Date(),
        expires_at: magic_link.expires_at,
    });
    const {id} = await db('magic_links').where({token_hash}).first('id');
    req.session.magic_link_id = id;
    await save_session(req);
}

// The address this browser last asked a code for, spent or expired too: the
// lookup that follows answers those as any wrong code. Null when it asked
// for none.
async function magic_link_email_of_session(req)
{
    const magic_link = await db('magic_links').where({id: req.session.magic_link_id ?? 0}).first('email');
    return magic_link ? magic_link.email : null;
}

async function find_magic_link_to_open(token, now)
{
    if (config.flows.magic_link.mode === 'code') {
        return {error: 'Sign-in by link is disabled', magic_link: null};
    }
    if ((typeof token !== 'string') || !token) {
        return {error: 'Missing token', magic_link: null};
    }

    const magic_link = await db('magic_links')
        .whereNull('used_at')
        .where('token_hash', crypto_hash_sha256(token).toString('base64url'))
        .where('expires_at', '>', now)
        .first();
    if (!magic_link) {
        return {error: 'Invalid or expired magic link', magic_link: null};
    }
    if (!config.sign_up.enabled) {
        try {
            await find_email_identity_for_sign_in(magic_link.email_normalized);
        }
        catch (error) {
            if (!(error instanceof UserFriendlyError)) {
                throw error;
            }
            return {error: error.message, magic_link: null};
        }
    }
    return {error: null, magic_link};
}

// A magic link proves control of the mailbox, not ownership of whichever
// account happens to have registered that address. Anyone can sign up with
// anyone's e-mail and leave it unverified, so signing the link's recipient
// into such an account would hand them to the squatter (and, with a password
// on that account, hand the recipient's future activity to the squatter).
// Only a verified identity signs in; a pending one is refused with directions.
// The link or code is spent, a pending address of another account released,
// and the account found or made, in one transaction (AW-112): a failure
// halfway leaves neither a user without its address nor a spent link, and
// the same link or code tries again. Null when the link was spent already.
// The address is the one typed when the link was mailed. Two links to one new
// address opened at once both make the account: the unique index on
// user_identities stops the later insert once the other commits, its
// transaction is rolled back whole, its link unspent, and once more it finds
// the account the other made.
// An account the release would leave nothing to sign in with goes on the
// person's "not my account" alone; without it the release is refused, the
// link or code unspent.
async function prove_mailbox(req, magic_link, now, {not_mine})
{
    try {
        return await prove_mailbox_once(req, magic_link, now, {not_mine});
    }
    catch (error) {
        if (!is_unique_violation(error)) {
            throw error;
        }
        return prove_mailbox_once(req, magic_link, now, {not_mine});
    }
}

async function prove_mailbox_once(req, magic_link, now, {not_mine})
{
    // A code is spent in every browser that holds it, and so is the link of
    // its mail (magic_link_code_share): its rows are spent at once, by id, so
    // two codes of one address proved at the same moment lock no row of each
    // other's (a deadlock on MySQL). Read before the transaction, which
    // writes first; one row of them spent already spends the code.
    const rows = magic_link.code_hash ? await db('magic_links').where({email_normalized: magic_link.email_normalized, code_hash: magic_link.code_hash}).select('id', 'used_at') : [magic_link];
    if (rows.some(v => v.used_at)) {
        return null;
    }

    let user_removed = null;

    // The account that held the address in a spelling of its own when the
    // link was mailed may be gone since: a new one holds the composed one.
    const email_normalized = await name_normalized_find(const_user_identity.email, magic_link.email_normalized);

    const out = await db.transaction(async function () {
        const consumed = await db('magic_links').whereIn('id', rows.map(v => v.id)).whereNull('used_at').update({used_at: now, updated_at: now});
        if (!consumed) {
            return null;
        }
        if (config.sign_up.enabled) {
            user_removed = await release_pending_email(req, email_normalized, {proof: true, keep_account: !not_mine, now});
        }
        const ident = await find_email_identity_for_sign_in(email_normalized);
        if (ident) {
            const user = await db('users').where({id: ident.user_id}).first();
            // The access rules see every address of the account (AW-28). One
            // of them refused leaves the link or code unspent, as a refused
            // address of its own does: the same one goes through once the
            // rules let it.
            const refusal = await account_email_refusal(user);
            if (refusal) {
                throw new EmailNotAuthorized(refusal.error);
            }
            return {user, ident, created: false};
        }
        const user = await users_create();
        const fresh_ident = {type: const_user_identity.email, value: magic_link.email, value_normalized: email_normalized};
        await db('user_identities').insert({...fresh_ident, uid: random_uid_user_identity(), user_id: user.id, created_at: now, updated_at: now, verified_at: now});
        await assign_primary_email(user.id);
        return {user, ident: fresh_ident, created: true};
    });
    await user_uploads_remove(user_removed);
    return out;
}

// Whether the proof of this link or code would remove an account: the one
// that holds the address unconfirmed and has nothing else to sign in with.
// It may be the person's own, signed up where nobody had to confirm the
// address: the page asks whose it is, and removes it on "not my account"
// alone. Asked only past the proof, so it tells nothing to someone who does
// not read the mailbox.
async function is_account_removed_on_proof(magic_link, now)
{
    if (!config.sign_up.enabled) {
        return false;
    }
    const pending_email = await pending_email_find_to_release(magic_link.email_normalized, {proof: true, now});
    return Boolean(pending_email?.removes_account);
}

async function find_email_identity_for_sign_in(email_normalized)
{
    const ident = await db('user_identities').where({type: const_user_identity.email, value_normalized: email_normalized}).first();
    if (!ident) {
        assert_sign_up_enabled();
        return null;
    }
    if (!ident.verified_at) {
        throw new Forbidden('This email address is registered but not yet verified: sign in with your password and verify it first');
    }
    return ident;
}

module.exports = routes;

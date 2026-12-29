const AccountWouldBeRemoved = require('../errors/classes/AccountWouldBeRemoved');
const Conflict = require('../errors/classes/Conflict');
const Forbidden = require('../errors/classes/Forbidden');
const ProviderAccountIdMissing = require('../errors/classes/ProviderAccountIdMissing');
const Unauthorized = require('../errors/classes/Unauthorized');
const UserFriendlyError = require('@vbarbarosh/node-helpers/src/errors/UserFriendlyError');
const access_refusal_from_identities = require('../access_refusal_from_identities');
const assert_confirmation_shown = require('../assert/assert_confirmation_shown');
const assert_removal_allowed = require('../assert/assert_removal_allowed');
const assert_sign_up_enabled = require('../assert/assert_sign_up_enabled');
const assign_primary_email = require('../assign_primary_email');
const auth_middleware = require('../middleware/auth_middleware');
const authorize_oauth_emails = require('../authorize_oauth_emails');
const avatar_url_from_provider = require('../avatar_url_from_provider');
const complete_sign_in = require('../../actions/complete_sign_in');
const complete_sign_up = require('../../actions/complete_sign_up');
const config = require('../../../config');
const confirmation_from_asked = require('../confirmation_from_asked');
const confirmation_from_session = require('../confirmation_from_session');
const const_auth_event = require('../const/const_auth_event');
const const_auth_event_status = require('../const/const_auth_event_status');
const const_oauth_intent = require('../const/const_oauth_intent');
const const_user_identity = require('../const/const_user_identity');
const create_email_verify_token = require('../create_email_verify_token');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const csrf_middleware = require('../middleware/csrf_middleware');
const db = require('../../../db');
const display_name_from_provider = require('../display_name_from_provider');
const format_date_pretty_24 = require('../format/format_date_pretty_24');
const get_user_email_and_name = require('../models/get_user_email_and_name');
const has_way_in = require('../has_way_in');
const insert_auth_event = require('../insert_auth_event');
const is_deadlock = require('../is_deadlock');
const is_recently_confirmed = require('../is_recently_confirmed');
const is_unique_violation = require('../is_unique_violation');
const oauth_intent_from_state = require('../oauth_intent_from_state');
const oauth_state_from_intent = require('../oauth_state_from_intent');
const pending_email_find_to_release = require('../pending_email_find_to_release');
const random_base62 = require('../random/random_base62');
const random_uid_user_identity = require('../random/random_uid_user_identity');
const record_confirmation = require('../record_confirmation');
const redirect = require('../redirect');
const release_pending_email = require('../release_pending_email');
const require_confirmation = require('../require_confirmation');
const return_url_from_request = require('../return_url_from_request');
const save_session = require('../session/save_session');
const send_confirm_code = require('../send_confirm_code');
const send_email_nothrow = require('../send_email_nothrow');
const spend_confirmation = require('../spend_confirmation');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const user_uploads_remove = require('../user_uploads_remove');
const users_create = require('../models/users_create');
const ws_lease_check_when_done = require('../ws_lease_check_when_done');

const ERROR_CONNECT_WOULD_REMOVE_ACCOUNT = 'An account already uses this address and never confirmed it. Yours? Sign in to it with its password. Not yours? Connect anyway: that one is removed.';
const SECOND = 1000;

function make_oauth_flow(oauth_provider)
{
    const {route_authorize, route_callback, route_connect, route_disconnect} = oauth_provider;

    return [
        {req: `GET ${route_authorize}`, fn: authorize_get.bind(null, oauth_provider)},
        {req: `GET ${route_callback}`, fn: callback_get.bind(null, oauth_provider)},
        {req: `POST ${route_connect}`, fn: [auth_middleware, csrf_middleware, connect_post.bind(null, oauth_provider)]},
        {req: `POST ${route_disconnect}`, fn: [auth_middleware, csrf_middleware, disconnect_post.bind(null, oauth_provider)]},
    ];
}

// GET /auth/google
async function authorize_get(oauth_provider, req, res)
{
    let intent = const_oauth_intent.login;
    if (req.query.connect) {
        intent = const_oauth_intent.connect;
    }
    if (req.query.confirm) {
        intent = const_oauth_intent.confirm;
    }
    if (intent === const_oauth_intent.connect) {
        assert_connect_goes_on(oauth_provider, req);
    }
    await provider_open(oauth_provider, req, res, intent);
}

// POST /auth/google/connect
async function connect_post(oauth_provider, req, res)
{
    await provider_open(oauth_provider, req, res, const_oauth_intent.connect);
}

// A connect starts with the profile's post: by a link, one on another site
// sent whoever was signed in here to the provider, and connected the account
// that came back (AW-68). By its address goes on only the connect that waits
// in this session: the owner has just confirmed it, or answers its ask about
// an account that would be removed, whose link has the ask's uid.
function assert_connect_goes_on(oauth_provider, req)
{
    const {user_id, confirmed_for, oauth_not_mine} = req.session;
    if (!user_id) {
        throw new Unauthorized('Authentication required');
    }
    const is_confirmed = is_recently_confirmed(req) && (confirmed_for?.reason === 'provider_connect') && (confirmed_for.provider === oauth_provider.user_identity_type);
    const is_answered = Boolean(oauth_not_mine) && (req.query.not_mine === oauth_not_mine.uid);
    if (!is_confirmed && !is_answered) {
        throw new Forbidden('Nothing was connected: press Connect beside the account you want');
    }
}

// Sends the browser to the provider, for one of three: to sign in, to
// connect an account, to confirm it is the owner. The provider's return finds
// in the session what it was for (callback_get).
async function provider_open(oauth_provider, req, res, intent)
{
    const state = oauth_state_from_intent(intent);
    const oauth_code_verifier = random_base62(64);
    const code_challenge = crypto_hash_sha256(oauth_code_verifier).toString('base64url');
    const code_challenge_method = 'S256';

    req.session.oauth_state = state;
    // The state is this provider's: another provider's return that carries
    // it is refused (callback_get).
    req.session.oauth_state_provider = oauth_provider.user_identity_type;
    req.session.oauth_code_verifier = oauth_code_verifier;
    // The page the sign-in was asked for waits here while the person is at
    // the provider; the callback lands there.
    req.session.oauth_return_url = (intent === const_oauth_intent.login) ? return_url_from_request(req) : null;
    // The ask the confirm page showed beside this button: the return gives
    // its proof for that one and no other (AW-139).
    req.session.oauth_confirmation_uid = (typeof req.query.confirmation_uid === 'string') ? req.query.confirmation_uid : null;
    // "Start a new account" on the ask about an account that would be
    // removed: its link alone carries the ask's uid, and the return then
    // counts as "not my account". Any other start forgets the ask, so a
    // link made elsewhere answers nothing. A confirmation takes no answer
    // and leaves it to the connect that waits for it.
    if (req.session.oauth_not_mine && (intent !== const_oauth_intent.confirm) && (req.query.not_mine !== req.session.oauth_not_mine.uid)) {
        delete req.session.oauth_not_mine;
    }
    await save_session(req);

    // A confirmation asks the provider for a new sign-in where it can be
    // asked: Microsoft and Facebook; the others answer at once where the
    // browser is still signed in to them (AW-123).
    let url = oauth_provider.build_authorization_url(state, code_challenge, code_challenge_method);
    if ((intent === const_oauth_intent.confirm) && oauth_provider.reauthenticate_params) {
        url = urlmod(url, oauth_provider.reauthenticate_params);
    }
    res.redirect(url);
}

// GET /auth/google/callback
async function callback_get(oauth_provider, req, res)
{
    const {code, state} = req.query;
    const {oauth_state, oauth_state_provider, oauth_code_verifier, oauth_return_url, oauth_confirmation_uid, oauth_not_mine} = req.session;

    // Prevent accidentally losing state on invalid requests
    // delete req.session.oauth_state;

    if (!code) {
        throw new Unauthorized('Missing OAuth code');
    }
    // The state of the last start, and only at the return of the provider it
    // was given to: compared by its value alone, a state made for Google
    // signed a GitHub account in at GitHub's return, and the start it was made
    // for then failed at its own.
    if (!state || (state !== oauth_state) || (oauth_state_provider !== oauth_provider.user_identity_type)) {
        throw new Unauthorized('Invalid OAuth state');
    }

    delete req.session.oauth_state;
    delete req.session.oauth_state_provider;
    delete req.session.oauth_code_verifier;
    delete req.session.oauth_return_url;
    delete req.session.oauth_confirmation_uid;
    delete req.session.oauth_not_mine;
    res.locals.return_url = oauth_return_url;
    res.locals.adds_fragment = oauth_provider.adds_fragment;

    const tokens = await oauth_provider.exchange_code_for_tokens(code, oauth_code_verifier);
    const user_info = await oauth_provider.fetch_user_info(tokens);
    const sub = oauth_sub(user_info.sub);

    let ident = await db('user_identities').where({type: oauth_provider.user_identity_type, value_normalized: sub}).first();

    const oauth_intent = oauth_intent_from_state(state);
    if (oauth_intent === const_oauth_intent.confirm) {
        if (oauth_not_mine) {
            req.session.oauth_not_mine = oauth_not_mine;
        }
        await confirm_with_provider(oauth_provider, req, res, ident, oauth_confirmation_uid ?? null);
        return;
    }
    // An address the provider does not vouch for (Facebook's, AW-05) passes
    // the access rules as a verified one does and stands in for one at
    // sign-in: it is stored pending, and under an allow list the session it
    // opens waits at email verification until Authwall's own link is opened.
    const pending_emails = await authorize_oauth_emails(user_info.pending_emails ?? []);
    const verified_emails = await authorize_oauth_emails(user_info.verified_emails,
        {require_one_when_access_rules: (oauth_intent === const_oauth_intent.login) && !pending_emails.length}
    );
    const provider_emails = [...verified_emails, ...pending_emails].map(v => v.email);
    // What the provider confirmed, kept on its identity, and apart from it
    // what it gave unconfirmed (Facebook's): an account with no address of its
    // own meets the rules with either at every door (AW-120), and only the
    // first is the provider's word that the mailbox is its user's (AW-170).
    const provider_emails_json = JSON.stringify(verified_emails.map(v => v.email_normalized));
    const provider_unconfirmed_emails_json = JSON.stringify(pending_emails.map(v => v.email_normalized));

    // Connect account flow
    if (oauth_intent === const_oauth_intent.connect) {

        if (!req.session.user_id) {
            throw new Unauthorized('Authentication required');
        }

        if (await connect_answer_if_linked(oauth_provider, req, res, ident, sub)) {
            return;
        }

        // The profile asks as the sign-in page does, before the owner is
        // asked to confirm: "Connect anyway" comes through the provider
        // once more with the uid of the ask.
        const not_mine_emails = oauth_not_mine ? oauth_not_mine.emails : [];
        await ask_before_an_account_is_removed(oauth_provider, req, verified_emails, not_mine_emails, {
            user_id: req.session.user_id,
            params: {connect: 1},
            message: ERROR_CONNECT_WOULD_REMOVE_ACCOUNT,
        });

        // The primary address vouches for the owner. A provider account under
        // any other address waits until the owner confirms it is them for this
        // connect of this account (AW-24, AW-81): another account at the same
        // provider, signed in to by the time the flow comes back, asks again
        // (AW-108).
        // The answer "not mine" outlives the confirmation: its uid goes with
        // the way back, and no second ask follows.
        // The password alone confirms no connect where the primary address
        // gets a code: whoever found it out connected an account of their
        // own, and went on signing in with it after the owner's reset.
        const asked = {
            next: urlmod(oauth_provider.route_authorize, oauth_not_mine ? {connect: 1, not_mine: oauth_not_mine.uid} : {connect: 1}),
            reason: 'provider_connect',
            provider: oauth_provider.user_identity_type,
            subject: sub,
            provider_emails,
            is_password_refused: await is_confirm_code_mailable(req.session.user_id),
        };
        if (!await returns_primary_email(req.session.user_id, oauth_provider, verified_emails) && !await spend_confirmation(req, asked)) {
            req.session.confirmation = confirmation_from_asked(asked);
            if (oauth_not_mine) {
                req.session.oauth_not_mine = oauth_not_mine;
            }
            await save_session(req);
            await insert_auth_event({
                req,
                ident: {
                    type: oauth_provider.user_identity_type,
                    value: sub,
                    value_normalized: sub,
                },
                event_type: const_auth_event.identity_added,
                event_status: const_auth_event_status.noop,
                custom: {reason: 'confirmation_required'},
            });
            try {
                await send_confirm_code(req);
            }
            catch (error) {
                // No primary or no mailer: the confirmation page offers
                // the password. Or a code already on its way.
                if (!(error instanceof UserFriendlyError)) {
                    throw error;
                }
            }
            return res.redirect(config.pages.confirm);
        }
        delete req.session.confirmation;

        // The provider, then every address it verified, its primary first
        // (docs/oauth-providers.md), unless another account holds it. One
        // taken from a pending account may remove the account, and its
        // sockets close as this is done. All in one transaction: a connect
        // that fails halfway leaves nothing, and the next one adds them all,
        // where it was answered "already connected" with the addresses left
        // out (AW-125).
        ws_lease_check_when_done(res);
        let users_removed;
        try {
            users_removed = await db.transaction(async function () {
                const now = new Date();
                await db('user_identities').insert({
                    uid: random_uid_user_identity(),
                    user_id: req.session.user_id,
                    type: oauth_provider.user_identity_type,
                    value: sub,
                    value_normalized: sub,
                    created_at: now,
                    updated_at: now,
                    verified_at: now,
                    provider_emails: provider_emails_json,
                    provider_unconfirmed_emails: provider_unconfirmed_emails_json,
                });
                await insert_auth_event({
                    req,
                    ident: {
                        type: oauth_provider.user_identity_type,
                        value: sub,
                        value_normalized: sub,
                    },
                    event_type: const_auth_event.identity_added,
                });
                const out = [];
                for (const verified_email of verified_emails) {
                    const not_mine = not_mine_emails.includes(verified_email.email_normalized);
                    out.push(await release_pending_email(req, verified_email.email_normalized, {user_id: req.session.user_id, proof: true, keep_account: !not_mine}));
                    const row = {
                        uid: random_uid_user_identity(),
                        user_id: req.session.user_id,
                        type: const_user_identity.email,
                        value: verified_email.email,
                        value_normalized: verified_email.email_normalized,
                        created_at: now,
                        updated_at: now,
                        verified_at: now,
                    };
                    await db('user_identities').insert(row).onConflict(['type', 'value_normalized']).ignore();

                    // The same address, still pending on this account, is the
                    // one the provider vouches for: it counts now (AW-51).
                    await db('user_identities')
                        .where({user_id: req.session.user_id, type: const_user_identity.email, value_normalized: verified_email.email_normalized})
                        .whereNull('verified_at')
                        .update({verified_at: now, updated_at: now});
                }
                if (verified_emails.length) {
                    await assign_primary_email(req.session.user_id);
                }
                return out;
            });
        }
        catch (error) {
            // Another browser connected it a moment before, to this account
            // or to another: the answer is the one it would get second. On
            // MySQL the other's addresses, added while this one waits on its
            // provider, may end it in a deadlock instead.
            if (!is_unique_violation(error) && !is_deadlock(error)) {
                throw error;
            }
            const linked = await provider_identity_find_committed(oauth_provider, sub);
            if (!await connect_answer_if_linked(oauth_provider, req, res, linked, sub)) {
                throw error;
            }
            return;
        }
        for (const user_removed of users_removed) {
            await user_uploads_remove(user_removed);
        }

        redirect(req, res, '/auth/profile');

        const user = await db('users').where({id: req.session.user_id}).first();
        const email_and_name = await get_user_email_and_name(req.session.user_id);
        if (email_and_name) {
            await send_email_nothrow({
                name: oauth_provider.email_connected,
                user,
                verified_only: true,
                placeholders: {
                    display_name: user.display_name,
                    email: provider_emails[0] ?? '',
                    date: format_date_pretty_24(new Date()),
                    ip: req.session.ip ?? 'n/a',
                    profile_link: config.public_url + config.pages.profile,
                    reset_link: config.public_url + urlmod(config.pages.password_reset_request, {email: email_and_name.email}),
                },
            });
        }
        return;
    }

    if (oauth_intent !== const_oauth_intent.login) {
        throw new Error(`Invalid OAuth intent: ${oauth_intent}`);
    }

    let user_id;

    // Login flow. It ends the session it replaces, and an address it takes
    // may remove a pending account: their sockets close as it is done.
    ws_lease_check_when_done(res);
    if (ident) {
        user_id = ident.user_id;
        // Before complete_sign_in judges the account by it.
        await db('user_identities').where({id: ident.id}).update({
            provider_emails: provider_emails_json,
            provider_unconfirmed_emails: provider_unconfirmed_emails_json,
            updated_at: new Date(),
        });
    }
    else {
        await assert_emails_unheld(oauth_provider, req, verified_emails, sub);
        assert_sign_up_enabled();
        const not_mine_emails = oauth_not_mine ? oauth_not_mine.emails : [];
        await ask_before_an_account_is_removed(oauth_provider, req, verified_emails, not_mine_emails, {
            params: oauth_return_url ? {return: oauth_return_url} : {},
            message: oauth_provider.error_account_would_be_removed,
        });
        let users_removed = [];
        try {
            users_removed = await db.transaction(async function () {
                const now = new Date();
                const display_name = display_name_from_provider(user_info.name);
                const avatar_url = avatar_url_from_provider(user_info.avatar);
                const user = await users_create({display_name, avatar_url});
                user_id = user.id;

                // In the transaction: a sign-up that fails halfway takes no
                // address (AW-125). The provider's word proves its
                // addresses; its pending one claims only (AW-82).
                const out = [];
                for (const verified_email of verified_emails) {
                    const not_mine = not_mine_emails.includes(verified_email.email_normalized);
                    out.push(await release_pending_email(req, verified_email.email_normalized, {proof: true, keep_account: !not_mine}));
                }
                if (!verified_emails.length && pending_emails[0]) {
                    out.push(await release_pending_email(req, pending_emails[0].email_normalized));
                }
                await db('user_identities').insert({
                    uid: random_uid_user_identity(),
                    user_id,
                    type: oauth_provider.user_identity_type,
                    value: sub,
                    value_normalized: sub,
                    created_at: now,
                    updated_at: now,
                    verified_at: now,
                    provider_emails: provider_emails_json,
                    provider_unconfirmed_emails: provider_unconfirmed_emails_json,
                });
                // Every verified address, the provider's primary first: the
                // oldest becomes the account's primary.
                for (const verified_email of verified_emails) {
                    const row = {
                        uid: random_uid_user_identity(),
                        user_id,
                        type: const_user_identity.email,
                        value: verified_email.email,
                        value_normalized: verified_email.email_normalized,
                        created_at: now,
                        updated_at: now,
                        verified_at: now,
                    };
                    await db('user_identities').insert(row).onConflict(['type', 'value_normalized']).ignore();
                }
                if (verified_emails.length) {
                    await assign_primary_email(user_id);
                }
                // An address another account holds stays with it, as a verified
                // one does.
                const pending_email = pending_emails[0];
                if (!verified_emails.length && pending_email) {
                    const row = {
                        uid: random_uid_user_identity(),
                        user_id,
                        type: const_user_identity.email,
                        value: pending_email.email,
                        value_normalized: pending_email.email_normalized,
                        created_at: now,
                        updated_at: now,
                        verified_at: null,
                    };
                    await db('user_identities').insert(row).onConflict(['type', 'value_normalized']).ignore();
                }
                return out;
            });
        }
        catch (error) {
            // The same person's other browser made the account a moment
            // before: the unique index on user_identities stopped this one,
            // or on MySQL the two inserts deadlocked. This one signs in to
            // the account the other made.
            if (!is_unique_violation(error) && !is_deadlock(error)) {
                throw error;
            }
            ident = await provider_identity_find_committed(oauth_provider, sub);
            if (!ident) {
                throw error;
            }
            user_id = ident.user_id;
        }
        for (const user_removed of users_removed) {
            await user_uploads_remove(user_removed);
        }
    }

    const user = await db('users').where({id: user_id}).first();

    if (ident) {
        await complete_sign_in(req, res, user, ident);
    }
    else {
        const {token, code} = await create_pending_email_token(user_id);
        const oauth_ident = {type: oauth_provider.user_identity_type, value: sub, value_normalized: sub};
        await complete_sign_up(req, res, user, token, oauth_ident, {}, code);
    }
}

// Answers a connect when the provider account is linked already, or this
// account has one of this provider: its own, done, the profile opened;
// another account's, or a second one, refused in words. True once answered;
// false when neither holds and the connect goes on.
async function connect_answer_if_linked(oauth_provider, req, res, ident, sub)
{
    if (ident) {
        if (ident.user_id !== req.session.user_id) {
            await insert_auth_event({
                req,
                ident: {
                    type: oauth_provider.user_identity_type,
                    value: sub,
                    value_normalized: sub,
                },
                event_type: const_auth_event.identity_added,
                event_status: const_auth_event_status.failure,
                custom: {
                    reason: 'linked_to_another_user',
                },
            });
            throw new Conflict(oauth_provider.error_already_linked_to_another_user);
        }
        // already connected
        await insert_auth_event({
            req,
            ident,
            event_type: const_auth_event.identity_added,
            event_status: const_auth_event_status.noop,
            custom: {reason: 'already_connected'},
        });
        redirect(req, res, '/auth/profile');
        return true;
    }

    // One account per provider (a unique index backs it): a second one,
    // linked from a borrowed session, would outlive the owner's (AW-24).
    const connected = await db('user_identities').where({user_id: req.session.user_id, type: oauth_provider.user_identity_type}).first();
    if (connected) {
        await insert_auth_event({
            req,
            ident: {
                type: oauth_provider.user_identity_type,
                value: sub,
                value_normalized: sub,
            },
            event_type: const_auth_event.identity_added,
            event_status: const_auth_event_status.failure,
            custom: {reason: 'provider_already_connected'},
        });
        throw new Conflict(oauth_provider.error_already_connected);
    }
    return false;
}

// The provider account's identity as committed, read under a share lock,
// which waits for an insert another request has not committed yet: on MySQL
// two inserts of one key can deadlock before either commits.
async function provider_identity_find_committed(oauth_provider, sub)
{
    return db.transaction(async function () {
        return db('user_identities').where({type: oauth_provider.user_identity_type, value_normalized: sub}).forShare().first();
    });
}

// A sign-in with an address the provider vouches for, which another account
// holds verified, makes no second account: its owner signs in to that one and
// connects the provider from the profile (matching_email_never_links_a_provider.md). A
// pending holder stops nothing (AW-82). An address the provider gave
// unconfirmed (Facebook's) is never asked about: the answer would tell anyone
// which addresses have an account.
//
// Where nothing that is on signs in to that account but this provider, its
// owner cannot: their provider account was deleted and made again, with a new
// id, or they had a password before the passwords went off. The page then
// says to ask the administrator, who connects this provider account by the
// event recorded here (bin/provider-connect).
async function assert_emails_unheld(oauth_provider, req, verified_emails, sub)
{
    const users = await db('users').whereIn('id', db('user_identities')
        .select('user_id')
        .where({type: const_user_identity.email})
        .whereIn('value_normalized', verified_emails.map(v => v.email_normalized))
        .whereNotNull('verified_at'));
    if (!users.length) {
        return;
    }
    for (const user of users) {
        const others = await db('user_identities').where({user_id: user.id}).whereNot({type: oauth_provider.user_identity_type});
        if (has_way_in(user, others)) {
            throw new Conflict(oauth_provider.error_email_held_by_another_account);
        }
    }
    for (const user of users) {
        await insert_auth_event({
            req,
            user,
            ident: {
                type: oauth_provider.user_identity_type,
                value: sub,
                value_normalized: sub,
            },
            event_type: const_auth_event.sign_in,
            event_status: const_auth_event_status.failure,
            custom: {reason: 'waits_for_administrator'},
        });
    }
    throw new Conflict(oauth_provider.error_email_waits_for_administrator);
}

// An address the provider vouches for, held unconfirmed by an account with
// nothing else to sign in with: that account would go with it. It may be
// the person's own, signed up where nobody had to confirm the address, so
// the page asks whose it is first: the sign-in page at a sign-in, the
// profile at a connect (user_id: the account that connects, whose own
// pending address is no other account's). Its "Start a new account" or
// "Connect anyway" goes through the provider once more, with the uid of
// this ask beside params, and the return removes the account for the
// addresses asked about, no other. Asked only about an address the provider
// vouches for, so it tells nothing to someone who does not read that mailbox.
async function ask_before_an_account_is_removed(oauth_provider, req, verified_emails, not_mine_emails, {user_id = null, params, message})
{
    const emails = [];
    for (const verified_email of verified_emails) {
        const pending_email = await pending_email_find_to_release(verified_email.email_normalized, {user_id, proof: true});
        if (pending_email?.removes_account && !not_mine_emails.includes(verified_email.email_normalized)) {
            emails.push(verified_email.email_normalized);
        }
    }
    if (!emails.length) {
        return;
    }

    const uid = random_base62();
    req.session.oauth_not_mine = {uid, emails: [...not_mine_emails, ...emails]};
    req.session.ask_not_mine = {href: urlmod(oauth_provider.route_authorize, {not_mine: uid, ...params})};
    throw new AccountWouldBeRemoved(message);
}

// The link that confirms a new account's pending address, mailed with the
// welcome as an email sign-up's is. None when AUTHWALL_CONFIRM_EMAIL is off,
// when nothing is pending, or when the address was mailed within the resend
// cooldown: an account removed and made again must not mail it more often
// than a resend would.
async function create_pending_email_token(user_id)
{
    if (!config.confirm_email.enabled) {
        return {token: null, code: null};
    }

    const ident = await db('user_identities').where({user_id, type: const_user_identity.email}).whereNull('verified_at').first();
    if (!ident) {
        return {token: null, code: null};
    }

    const recent = await db('email_verify_tokens').where({email_normalized: ident.value_normalized}).orderBy('id', 'desc').first();
    if (recent && ((Date.now() - new Date(recent.created_at).getTime()) < config.confirm_email.resend_cooldown_seconds*SECOND)) {
        return {token: null, code: null};
    }

    return create_email_verify_token(user_id, ident.value_normalized);
}

// A sign-in with a provider account already linked to this user confirms it
// is the owner, as a code does (routes/confirm.js), for an account with no
// password only. Most providers ask nothing where the browser is still signed
// in to them, so the click proves the browser, not the person; an account
// with a password confirms with it (AW-123).
async function confirm_with_provider(oauth_provider, req, res, ident, shown_uid)
{
    if (!req.session.user_id) {
        throw new Unauthorized('Authentication required');
    }
    const custom = {method: oauth_provider.user_identity_type};
    const user = await db('users').where({id: req.session.user_id}).first();
    if (user.password_hash !== null) {
        await insert_auth_event({req, event_type: const_auth_event.identity_confirmed, event_status: const_auth_event_status.noop, custom: {...custom, reason: 'has_password'}});
        throw new Forbidden('Confirm with your password');
    }
    if (!ident || (ident.user_id !== req.session.user_id)) {
        await insert_auth_event({req, event_type: const_auth_event.identity_confirmed, event_status: const_auth_event_status.failure, custom});
        throw new Unauthorized('This account is not linked to yours: sign in with an account you have linked');
    }
    await assert_confirmation_shown(req, shown_uid, oauth_provider.user_identity_type);
    const enough = record_confirmation(req, 'provider');
    await save_session(req);
    await insert_auth_event({req, ident, event_type: const_auth_event.identity_confirmed, custom});
    // An action that wants a second way to confirm (account removal) comes
    // back to the confirmation page for it.
    if (!enough) {
        res.redirect(config.pages.confirm);
        return;
    }
    const {next = config.pages.profile} = confirmation_from_session(req.session) ?? {};
    res.redirect(next);
}

// Whether the owner can be asked for a code: it goes to the primary
// address (send_confirm_code).
async function is_confirm_code_mailable(user_id)
{
    if (!config.mailer.enabled) {
        return false;
    }
    return Boolean(await db('user_identities').where({user_id, type: const_user_identity.email}).whereNotNull('primary_at').first('id'));
}

// A provider account vouches for the owner only when it returns the account's
// primary address and the provider verifies the addresses it returns.
async function returns_primary_email(user_id, oauth_provider, verified_emails)
{
    if (!oauth_provider.verifies_email) {
        return false;
    }
    const primary = await db('user_identities').where({user_id, type: const_user_identity.email}).whereNotNull('primary_at').first();
    return Boolean(primary) && verified_emails.some(v => v.email_normalized === primary.value_normalized);
}

// Providers disagree on the JSON type of the subject identifier: GitHub
// returns a number, the rest return strings. It is stored as text, so it has
// to be normalized once, here, before it is used for either the lookup or the
// insert. Letting the raw value reach the lookup is not a cosmetic problem —
// SQLite does not apply text affinity to a bound integer, so the query matches
// nothing, and a returning user falls through to the sign-up branch and dies
// on the unique constraint.
function oauth_sub(value)
{
    if ((typeof value !== 'string') && (typeof value !== 'number')) {
        throw new ProviderAccountIdMissing();
    }

    const out = String(value).trim();
    if (!out) {
        throw new ProviderAccountIdMissing();
    }

    return out;
}

// POST /auth/google/disconnect
async function disconnect_post(oauth_provider, req, res)
{
    const user_id = req.session.user_id;
    const identities = await db('user_identities').where({user_id});
    const ident = identities.find(v => v.type === oauth_provider.user_identity_type);

    if (!ident) {
        await insert_auth_event({
            req,
            ident: {type: oauth_provider.user_identity_type},
            event_type: const_auth_event.identity_removed,
            event_status: const_auth_event_status.noop,
            custom: {reason: 'not_connected'},
        });
        return redirect(req, res, '/auth/profile');
    }

    const user = await db('users').where({id: user_id}).first();
    await assert_removal_allowed(req, ident, await disconnect_refusal(oauth_provider, user, identities, ident));
    await require_confirmation(req, {reason: 'provider_disconnect', next: config.pages.profile, message: 'Confirm it is you before disconnecting an account', disconnect: oauth_provider.user_identity_type});

    // Another removal of a way in may be in flight, from a second browser,
    // and the way counted above may be going too: what remains is judged
    // again with the account's row locked, and deleted in that transaction.
    const refusal = await db.transaction(async function () {
        const user_now = await db('users').where({id: user_id}).forUpdate().first();
        const out = await disconnect_refusal(oauth_provider, user_now, await db('user_identities').where({user_id}), ident);
        if (out === null) {
            await db('user_identities').where({id: ident.id}).delete();
        }
        return out;
    });
    await assert_removal_allowed(req, ident, refusal);

    await insert_auth_event({req, ident, event_type: const_auth_event.identity_removed});
    redirect(req, res, '/auth/profile');

    const email_and_name = await get_user_email_and_name(user_id);
    if (email_and_name) {
        await send_email_nothrow({
            name: oauth_provider.email_disconnected,
            user,
            verified_only: true,
            placeholders: {
                display_name: user.display_name,
                date: format_date_pretty_24(new Date()),
                ip: req.session.ip ?? 'n/a',
                reset_link: config.public_url + urlmod(config.pages.password_reset_request, {email: email_and_name.email}),
            },
        });
    }
}

// Why disconnecting `ident` would leave the account no way in, or null.
async function disconnect_refusal(oauth_provider, user, identities, ident)
{
    // What remains must still let the owner in, under the flows that are on
    // (has_way_in). An unconfirmed address is a way in only with a password:
    // a magic link or code for it is refused until it is confirmed, and no
    // reset goes to it; counted as a way, it stranded an account with no
    // password (M-02).
    const remaining = identities.filter(v => v.id !== ident.id);
    if (!has_way_in(user, remaining)) {
        return {reason: 'last_identity', message: oauth_provider.error_last_auth_method};
    }
    // Under email access rules the account must keep a way to meet them, as
    // at an address's removal: without this provider an account with no
    // verified address would be refused at every door, its own pages
    // included, and could add nothing back (AW-106).
    if (await access_refusal_from_identities(remaining)) {
        return {reason: 'last_way_under_access_rules', message: 'Cannot disconnect: a verified email is required to sign in'};
    }
    return null;
}

module.exports = make_oauth_flow;

const account_access_refusal = require('../helpers/account_access_refusal');
const config = require('../../config');
const confirmation_from_session = require('../helpers/confirmation_from_session');
const confirmation_key = require('../helpers/confirmation_key');
const const_user_identity = require('../helpers/const/const_user_identity');
const db = require('../../db');
const email_verification_required = require('../helpers/email_verification_required');
const frontend_confirmation = require('../helpers/models/frontend_confirmation');
const frontend_personal_access_tokens = require('../helpers/models/frontend_personal_access_tokens');
const frontend_sessions = require('../helpers/models/frontend_sessions');
const frontend_user_identities = require('../helpers/models/frontend_user_identities');
const has_email_access_rules = require('../helpers/has_email_access_rules');
const is_optional_auth_path = require('../helpers/is_optional_auth_path');
const is_public_path = require('../helpers/is_public_path');
const is_recently_confirmed = require('../helpers/is_recently_confirmed');
const pending_email_find_to_replace = require('../helpers/pending_email_find_to_replace');
const pkg = require('../../package.json');
const random_base62 = require('../helpers/random/random_base62');
const recent_confirmation_kinds = require('../helpers/recent_confirmation_kinds');
const session_cookie_count = require('../helpers/session/session_cookie_count');
const sessions_live = require('../helpers/session/sessions_live');
const target_origin_form = require('../helpers/target_origin_form');
const target_path = require('../helpers/target_path');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const SESSIONS_LISTED = 20;

const routes = [
    {req: 'GET /auth/status', fn: status_get},
    {req: 'GET /auth/sidecar', fn: sidecar_get},
];

// GET /auth/status
async function status_get(req, res)
{
    res.set('Cache-Control', 'no-store');

    // A personal access token is told who it is, not where and on what its
    // owner signs in: a token lives in scripts and CI secrets and leaks more
    // easily than a browser. Its answer keeps the browser's shape, with the
    // browser session's fields, the sessions and the tokens left empty.
    const bearer = !!req.auth?.personal_access_token_uid;
    const user_id = req.auth?.user_id ?? req.session?.user_id ?? null;
    // A browser's session starts here, where the token its forms send back
    // is handed out: a request that takes none, a gateway's check or a
    // file of a page, writes no sessions row, and spends no id.
    if (!bearer && !req.session.csrf_token) {
        req.session.csrf_token = random_base62();
    }

    let user = null;
    if (user_id) {
        user = await db('users').where({id: user_id}).first();
    }

    let error = req.session.error ?? null;
    delete req.session.error;
    // The ask a proof of the mailbox ended at, told once beside its
    // sentence: the page then offers "Start a new account", through `href`
    // for a provider (release_pending_email.js).
    const ask_not_mine = req.session.ask_not_mine ?? null;
    delete req.session.ask_not_mine;

    // A session the access rules came to refuse answers as signed out, with
    // the reason; it stays stored for when the rule is lifted (AW-80).
    const refusal = user && await account_access_refusal(user.id);
    if (refusal) {
        user = null;
        error = refusal.error;
    }

    // {
    //   "authenticated": true,
    //   "user": {...},
    //   "flows": {
    //     "password": {"allow_username": true, "allow_email": true},
    //     "magic_link": {"mode": "link_and_code"},
    //     "google": {}
    //   },
    //   "actions": {
    //     "can_sign_in": false,
    //     "can_sign_up": false,
    //     "can_sign_out": true,
    //     "can_change_password": true,
    //     "can_connect_google": true
    //   }
    // }

    const flows = {};
    if (config.flows.password.enabled) {
        const {allow_username, allow_email, min_password_length} = config.flows.password;
        flows.password = {
            allow_username,
            allow_email,
            allow_username_sign_up: config.sign_up.enabled && allow_username && !has_email_access_rules(),
            min_password_length,
        };
    }
    if (config.flows.magic_link.enabled) {
        flows.magic_link = {
            mode: config.flows.magic_link.mode,
        };
    }
    if (config.mailer.enabled && config.confirm_email.enabled) {
        flows.confirm_email = {
            mode: config.confirm_email.mode,
            code_length: config.confirm_email.code_length,
        };
    }
    if (config.flows.google.enabled) {
        flows.google = {};
    }
    if (config.flows.github.enabled) {
        flows.github = {};
    }
    if (config.flows.microsoft.enabled) {
        flows.microsoft = {};
    }
    if (config.flows.facebook.enabled) {
        flows.facebook = {};
    }
    if (config.flows.twitter.enabled) {
        flows.twitter = {};
    }
    if (config.flows.discord.enabled) {
        flows.discord = {};
    }

    if (!user) {
        res.send({
            error,
            ask_not_mine,
            authenticated: false,
            csrf_token: req.session.csrf_token,
            flows,
            actions: {
                can_sign_up: config.sign_up.enabled,
                can_change_email: config.mailer.enabled,
                can_manage_personal_access_tokens: false,
            },
            version: pkg.version,
        });
        return;
    }

    const identities = await db('user_identities').where('user_id', user_id);
    const confirm_email = await get_confirm_email_status(user.id, identities);

    const optional = {};
    if (confirm_email) {
        optional.confirm_email = confirm_email;
    }
    // The address the account is held at the verify step by: the page names
    // it, and offers to put the right one in its place (routes/email_add.js).
    const held_ident = bearer ? null : await pending_email_find_to_replace(req);
    if (held_ident) {
        optional.held_email = held_ident.value;
    }
    if (config.personal_access_tokens.enabled) {
        // Revoked tokens are hidden from this payload — revocation already lives
        // in auth_events for audit, and showing inactive tokens here only invites
        // label-collision confusion ("which 'My Laptop' is which?").
        const items = bearer ? [] : await db('personal_access_tokens')
            .where({user_id})
            .whereNull('revoked_at')
            .orderBy('id', 'desc');
        optional.personal_access_tokens = frontend_personal_access_tokens(items);
    }

    // POST /auth/change-password takes a password, a first one too, only on
    // an account with a verified email or username (M-13).
    const sign_in_names = [const_user_identity.email, const_user_identity.username];
    const can_change_password = config.flows.password.enabled && identities.some(v => v.verified_at && sign_in_names.includes(v.type));

    const account_sessions = bearer ? {sessions: [], unlisted_count: 0} : await account_sessions_list(user_id, req.sessionID);

    res.send({
        error,
        ask_not_mine: bearer ? null : ask_not_mine,
        authenticated: true,
        flows,
        actions: {
            can_sign_up: config.sign_up.enabled,
            can_change_email: config.mailer.enabled,
            can_change_password,
            can_manage_personal_access_tokens: config.personal_access_tokens.enabled,
        },
        user_uid: user.uid,
        user_slug: user.slug,
        csrf_token: bearer ? null : req.session.csrf_token,
        display_name: user.display_name,
        has_password: user.password_hash !== null,
        avatar_url: user.avatar_url, // ?? 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTYOiCQT7RdsZ50X6uSIX3IVaqwvfGiDD2EBQ&s',
        providers: frontend_user_identities(identities),
        current_session_uid: bearer ? null : req.sessionID,
        sessions: frontend_sessions(account_sessions.sessions),
        sessions_unlisted_count: account_sessions.unlisted_count,
        // An action waiting for the owner to confirm it is them (routes/confirm.js).
        confirmation: bearer ? null : frontend_confirmation(confirmation_from_session(req.session)),
        confirmed: bearer ? false : is_recently_confirmed(req),
        confirmed_with: bearer ? [] : confirmed_with(req),
        ...optional,
        version: pkg.version,
    });
}

// The sessions the page lists: this device, then the SESSIONS_LISTED others
// used most recently, newest first, and how many more there are. An account
// a test run signs in to on every push holds thousands, and the page drew
// every one. The store marks a use as its request ends, so this device can
// rank below others used since: it is taken by its uid.
async function account_sessions_list(user_id, session_uid)
{
    const now = new Date();
    const current = await sessions_live(now).where({user_id, uid: session_uid});
    const others = await sessions_live(now).where({user_id}).whereNot({uid: session_uid})
        .orderBy('last_seen_at', 'desc').orderBy('id', 'desc').limit(SESSIONS_LISTED);
    const {n} = await sessions_live(now).where({user_id}).whereNot({uid: session_uid}).count({n: '*'}).first();
    return {sessions: [...current, ...others], unlisted_count: Number(n) - others.length};
}

async function get_confirm_email_status(user_id, identities)
{
    if (!config.mailer.enabled || !config.confirm_email.enabled) {
        return null;
    }

    const ident = identities.find(v => v.type === const_user_identity.email && !v.verified_at);
    if (!ident) {
        return null;
    }

    const record = await db('email_verify_tokens')
        .where({
            user_id,
            email_normalized: ident.value_normalized,
        })
        .whereNull('used_at')
        .orderBy('id', 'desc')
        .first();

    if (!record) {
        return null;
    }

    const resend_available_at = new Date(new Date(record.created_at).getTime() + config.confirm_email.resend_cooldown_seconds * 1000);
    return {
        expires_at: new Date(record.expires_at).toJSON(),
        resend_available_at: resend_available_at.toJSON(),
    };
}

// GET /auth/sidecar
//
// The reverse proxy passes the original request path in X-Original-URI
// (nginx auth_request) or X-Forwarded-Uri (Caddy forward_auth). Each proxy
// overwrites only its own and passes a client's copy of the other, so two
// that name different paths leave the path unknown (H-02). When it is
// present, the sidecar applies the same public/optional-auth scoping the HTTP
// proxy applies, so a public asset is not held at sign-in in sidecar mode.
// When it is absent the path is treated as protected, matching the previous
// behavior.
//
// A 401 or 403 names in X-Auth-Redirect where the gateway sends the browser:
// sign-in, or the address to confirm, with the page asked as its return,
// path and query encoded here. Neither nginx nor Caddy can encode it for a
// query, and the address they built cut it at "&", "+" or "%23".
async function sidecar_get(req, res)
{
    // A decision holds for this request alone, its credential, its path and
    // the user it names: no cache between the gateway and Authwall keeps it
    // for the next one (AW-172).
    res.set('Cache-Control', 'no-store');

    const original_path = sidecar_original(req, target_path);
    const original_url = sidecar_original(req, target_origin_form);
    const sign_in_url = urlmod(config.pages.sign_in, {return: original_url});

    // The session cookie twice is refused, a public path too (AW-131): the
    // nginx recipes take it out of the app's Cookie header with one pattern,
    // which removes one copy, and the app would get the other. A script of
    // the app can plant the second for a path of its choosing.
    if (session_cookie_count(req.headers.cookie) > 1) {
        res.set('X-Auth-Redirect', sign_in_url);
        res.status(401).send();
        return;
    }

    // Public paths: admitted without an identity header, even for a signed-in
    // user, exactly as the proxy omits X-Auth-User for them.
    if (original_path !== null && is_public_path(original_path)) {
        res.status(200).send();
        return;
    }

    const user_id = req.auth?.user_id ?? req.session?.user_id ?? null;
    if (!user_id) {
        // Optional-auth paths are reachable anonymously (no identity header).
        if (original_path !== null && is_optional_auth_path(original_path)) {
            res.status(200).send();
            return;
        }
        res.set('X-Auth-Redirect', sign_in_url);
        res.status(401).send();
        return;
    }

    const user = await db('users').where({id: user_id}).first();
    if (!user) {
        res.set('X-Auth-Redirect', sign_in_url);
        res.status(401).send();
        return;
    }

    // As the proxy does: to sign in, where /auth/status names the reason (AW-80).
    if (await account_access_refusal(user.id)) {
        res.set('X-Auth-Redirect', sign_in_url);
        res.status(401).send();
        return;
    }

    // Same gate the HTTP proxy applies in sign_in_required — without it, a
    // sidecar deployment would admit users the proxy path holds at email
    // verification.
    //
    // 403 (not 401) because the credential is valid — the user is just not
    // authorized to use it yet. Bearer requests are skipped: they already had
    // verification enforced in personal_access_token_auth.
    if (!req.auth?.personal_access_token_uid && await email_verification_required(req)) {
        res.set('X-Auth-Redirect', urlmod(config.pages.email_verify_request, {return: original_url}));
        res.status(403).send();
        return;
    }

    res.setHeader('X-Auth-User',  user.uid);
    res.status(200).send();
}

// What the gateway's path headers name, each read by `read`: null when they
// name nothing readable, or two that disagree. Each copy of a header is one:
// Node joins copies with ", ", and a gateway that adds its own to the
// client's (Apache's RequestHeader add, HAProxy's add-header) had the two
// read as one path, which a client's public one began (AW-95).
function sidecar_original(req, read)
{
    const raws = ['x-original-uri', 'x-forwarded-uri'].flatMap(v => req.headersDistinct[v] ?? []);
    const values = raws.map(v => read(String(v)));
    if (!values.length || values.some(v => v === null || v !== values[0])) {
        return null;
    }
    return values[0];
}

// The ways the owner has confirmed for the confirmation now asked: an action
// that wants two (account removal) is asked the other way next.
function confirmed_with(req)
{
    if (!is_recently_confirmed(req) || (confirmation_key(req.session.confirmed_for) !== confirmation_key(confirmation_from_session(req.session)))) {
        return [];
    }
    return recent_confirmation_kinds(req);
}

module.exports = routes;

const assert_shape = require('../helpers/assert/assert_shape');
const config = require('../../config');
const const_email = require('../helpers/const/const_email');
const const_user_identity = require('../helpers/const/const_user_identity');
const http_get_json = require('../http/http_get_json');
const http_post_json = require('../http/http_post_json');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const oauth_provider_github = {
    user_identity_type: const_user_identity.oauth_github,
    verifies_email: true,
    email_connected: const_email.github_connected,
    email_disconnected: const_email.github_disconnected,
    error_already_linked_to_another_user: 'GitHub account already linked to another user',
    error_email_held_by_another_account: 'An account already uses this address: sign in to it, then connect GitHub from your profile',
    error_email_waits_for_administrator: 'An account already uses this address: ask your administrator to connect this GitHub account to it',
    error_account_would_be_removed: 'An account already uses this address and never confirmed it. Yours? Sign in with its password, then connect GitHub from your profile. Not yours? Start a new account: that one is removed.',
    error_already_connected: 'A GitHub account is already connected; disconnect it first',
    error_last_auth_method: 'Cannot disconnect GitHub: it is your only sign-in method',
    error_secret_refused: 'Nobody signs in with GitHub: it refuses AUTHWALL_GITHUB_CLIENT_ID and AUTHWALL_GITHUB_CLIENT_SECRET',
    route_authorize: '/auth/github',
    route_callback: '/auth/github/callback',
    route_connect: '/auth/github/connect',
    route_disconnect: '/auth/github/disconnect',
    // Its answers to a made-up code (oauth_secret_check); 'Not Found' is an
    // app that is gone.
    // https://docs.github.com/en/apps/oauth-apps/maintaining-oauth-apps/troubleshooting-oauth-app-access-token-request-errors
    secret_refused_words: ['incorrect_client_credentials', 'Not Found'],
    secret_accepted_words: ['bad_verification_code'],
    build_authorization_url,
    exchange_code_for_tokens,
    fetch_user_info,
};

function build_authorization_url(state, code_challenge, code_challenge_method)
{
    return urlmod('https://github.com/login/oauth/authorize', {
        client_id: config.flows.github.client_id,
        redirect_uri: config.flows.github.redirect_url,
        scope: 'user:email',
        prompt: 'select_account',
        state,
        code_challenge,
        code_challenge_method,
    });
}

async function exchange_code_for_tokens(code, code_verifier, options)
{
    const tokens = await http_post_json('https://github.com/login/oauth/access_token', {
        client_id: config.flows.github.client_id,
        client_secret: config.flows.github.client_secret,
        redirect_uri: config.flows.github.redirect_url,
        code,
        code_verifier,
    }, options);

    return tokens;
}

async function fetch_user_info(tokens)
{
    const user_info = await http_get_json('https://api.github.com/user', {
        headers: {Authorization: `Bearer ${tokens.access_token}`},
    });

    const user_emails = await http_get_json('https://api.github.com/user/emails', {
        headers: {Authorization: `Bearer ${tokens.access_token}`},
    });

    assert_shape(user_emails, assert_shape.array_of({
        email: String,
        primary: Boolean,
        verified: Boolean,
        visibility: assert_shape.enum(null, 'public', 'private'),
    }));

    return {
        sub: user_info.id,
        name: user_info.name,
        avatar: user_info.avatar_url,
        verified_emails: user_emails.filter(v => v.verified).sort(fcmp_user_emails).map(v => v.email),
    };
}

function fcmp_user_emails(a, b)
{
    return Number(b.primary) - Number(a.primary);
}

module.exports = oauth_provider_github;

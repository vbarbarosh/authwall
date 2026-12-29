const config = require('../../config');
const const_email = require('../helpers/const/const_email');
const const_user_identity = require('../helpers/const/const_user_identity');
const http_get_json = require('../http/http_get_json');
const http_post_urlencoded = require('../http/http_post_urlencoded');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const oauth_provider_facebook = {
    user_identity_type: const_user_identity.oauth_facebook,
    verifies_email: false,
    email_connected: const_email.facebook_connected,
    email_disconnected: const_email.facebook_disconnected,
    error_already_linked_to_another_user: 'Facebook account already linked to another user',
    error_email_held_by_another_account: 'An account already uses this address: sign in to it, then connect Facebook from your profile',
    error_email_waits_for_administrator: 'An account already uses this address: ask your administrator to connect this Facebook account to it',
    error_account_would_be_removed: 'An account already uses this address and never confirmed it. Yours? Sign in with its password, then connect Facebook from your profile. Not yours? Start a new account: that one is removed.',
    error_already_connected: 'A Facebook account is already connected; disconnect it first',
    error_last_auth_method: 'Cannot disconnect Facebook: it is your only sign-in method',
    error_secret_refused: 'Nobody signs in with Facebook: it refuses AUTHWALL_FACEBOOK_CLIENT_ID and AUTHWALL_FACEBOOK_CLIENT_SECRET',
    route_authorize: '/auth/facebook',
    route_callback: '/auth/facebook/callback',
    route_connect: '/auth/facebook/connect',
    route_disconnect: '/auth/facebook/disconnect',
    // At a confirmation, the person signs in again (AW-123).
    reauthenticate_params: {auth_type: 'reauthenticate'},
    // It sends the person back with "#_=_" after the callback's address
    // (src/helpers/redirect.js).
    adds_fragment: true,
    // Its answers to a request for the app's own token (oauth_secret_check).
    // Its codes do not tell: 1 is a wrong secret, and any trouble of its own.
    secret_refused_words: ['Error validating client secret.', 'Invalid Client ID'],
    secret_accepted_words: [],
    build_authorization_url,
    exchange_code_for_tokens,
    fetch_app_tokens,
    fetch_user_info,
};

function build_authorization_url(state, code_challenge, code_challenge_method)
{
    return urlmod('https://www.facebook.com/v22.0/dialog/oauth', {
        client_id: config.flows.facebook.client_id,
        redirect_uri: config.flows.facebook.redirect_url,
        response_type: 'code',
        scope: 'email',
        state,
        code_challenge,
        code_challenge_method,
    });
}

// The Graph API accepts the exchange as either a GET query or a POST body.
// The body form keeps the app secret out of every place a URL is recorded:
// proxy logs, the SDK's HTTP breadcrumbs, and provider-side request logs.
async function exchange_code_for_tokens(code, code_verifier)
{
    return http_post_urlencoded('https://graph.facebook.com/v22.0/oauth/access_token', {
        client_id: config.flows.facebook.client_id,
        client_secret: config.flows.facebook.client_secret,
        redirect_uri: config.flows.facebook.redirect_url,
        code,
        code_verifier,
    });
}

// The app's own token, which Facebook gives for the ID and secret alone.
// https://developers.facebook.com/docs/facebook-login/guides/access-tokens
function fetch_app_tokens(options)
{
    const body = {
        client_id: config.flows.facebook.client_id,
        client_secret: config.flows.facebook.client_secret,
        grant_type: 'client_credentials',
    };
    return http_post_urlencoded('https://graph.facebook.com/v22.0/oauth/access_token', body, options);
}

// Facebook returns "the primary email on the profile" and never says whether
// it confirmed it: no flag beside it, as Google's email_verified or GitHub's
// verified is (AW-05). So the address is pending, never verified: Authwall
// stores it so and mails its own link; it counts once that link is opened.
async function fetch_user_info(tokens)
{
    const user_info = await http_get_json(urlmod('https://graph.facebook.com/v22.0/me', {fields: 'id,name,email,picture'}), {
        headers: {Authorization: `Bearer ${tokens.access_token}`},
    });
    const {data: picture} = user_info.picture ?? {};

    return {
        sub: user_info.id,
        name: user_info.name || null,
        avatar: picture?.url || null,
        verified_emails: [],
        pending_emails: [user_info.email].filter(Boolean),
    };
}

module.exports = oauth_provider_facebook;

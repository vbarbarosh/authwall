const config = require('../../config');
const const_email = require('../helpers/const/const_email');
const const_user_identity = require('../helpers/const/const_user_identity');
const http_get_json = require('../http/http_get_json');
const http_post_urlencoded = require('../http/http_post_urlencoded');
const oauth_id_token_claims = require('../helpers/oauth_id_token_claims');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// v2.0 ID tokens name the tenant in the issuer; personal accounts come from
// the tenant 9188040d-6c67-4c5b-b112-36a304b66dad.
const ISSUER = /^https:\/\/login\.microsoftonline\.com\/([0-9a-f-]{36})\/v2\.0$/;

const oauth_provider_microsoft = {
    user_identity_type: const_user_identity.oauth_microsoft,
    verifies_email: true,
    email_connected: const_email.microsoft_connected,
    email_disconnected: const_email.microsoft_disconnected,
    error_already_linked_to_another_user: 'Microsoft account already linked to another user',
    error_email_held_by_another_account: 'An account already uses this address: sign in to it, then connect Microsoft from your profile',
    error_email_waits_for_administrator: 'An account already uses this address: ask your administrator to connect this Microsoft account to it',
    error_account_would_be_removed: 'An account already uses this address and never confirmed it. Yours? Sign in with its password, then connect Microsoft from your profile. Not yours? Start a new account: that one is removed.',
    error_already_connected: 'A Microsoft account is already connected; disconnect it first',
    error_last_auth_method: 'Cannot disconnect Microsoft: it is your only sign-in method',
    route_authorize: '/auth/microsoft',
    route_callback: '/auth/microsoft/callback',
    route_connect: '/auth/microsoft/connect',
    route_disconnect: '/auth/microsoft/disconnect',
    // At a confirmation, the person signs in again (AW-123).
    reauthenticate_params: {prompt: 'login'},
    build_authorization_url,
    exchange_code_for_tokens,
    fetch_user_info,
};

function build_authorization_url(state, code_challenge, code_challenge_method)
{
    return urlmod('https://login.microsoftonline.com/common/oauth2/v2.0/authorize', {
        client_id: config.flows.microsoft.client_id,
        redirect_uri: config.flows.microsoft.redirect_url,
        response_type: 'code',
        scope: 'openid email profile',
        prompt: 'select_account',
        state,
        code_challenge,
        code_challenge_method,
    });
}

async function exchange_code_for_tokens(code, code_verifier)
{
    const tokens = await http_post_urlencoded('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
        client_id: config.flows.microsoft.client_id,
        client_secret: config.flows.microsoft.client_secret,
        redirect_uri: config.flows.microsoft.redirect_url,
        grant_type: 'authorization_code',
        code,
        code_verifier,
    });

    return tokens;
}

async function fetch_user_info(token)
{
    const openid_config = await http_get_json('https://login.microsoftonline.com/common/v2.0/.well-known/openid-configuration');
    const user_info = await http_get_json(openid_config.userinfo_endpoint, {
        headers: {Authorization: `Bearer ${token.access_token}`},
    });

    return {
        sub: user_info.sub,
        name: display_name(user_info),
        avatar: null,
        verified_emails: verified_emails(token, user_info),
    };
}

// Microsoft's `email` claim is set by whoever administers the account's tenant,
// and Microsoft documents it as mutable and unusable for authorization: on the
// `common` authority any tenant can put any address on an account. The one
// statement Microsoft stands behind is the `xms_edov` ID-token claim — the
// address's domain belongs to the tenant the account lives in and that tenant
// has verified it. So an address counts as verified only when the ID token
// from the token endpoint says so. Without the claim (the app registration has
// not requested it, or the tenant cannot vouch) the account is created with no
// email, exactly as a GitHub account with no verified address is, and the user
// adds one from the profile through Authwall's own verification.
function verified_emails(token, user_info)
{
    if (!token.id_token) {
        return [];
    }

    const claims = oauth_id_token_claims(token.id_token, {client_id: config.flows.microsoft.client_id, issuer: ISSUER});
    if (claims.tid !== ISSUER.exec(claims.iss)[1]) {
        throw new Error('Microsoft ID token names a tenant other than its issuer');
    }
    if (claims.sub !== user_info.sub) {
        throw new Error('Microsoft ID token subject does not match the userinfo subject');
    }

    return claims.xms_edov === true && claims.email ? [claims.email] : [];
}

// Microsoft's userinfo endpoint returns the OIDC `name` claim, same as every
// other provider here, so prefer it and fall back to the given/family pair.
//
// The fallback must not be built by template interpolation: with both claims
// absent, `${undefined} ${undefined}` produces the string "undefined undefined",
// which is truthy — so a `|| null` guard never fires and the literal text is
// stored as the user's display name.
function display_name(user_info)
{
    if (user_info.name) {
        return user_info.name;
    }

    return [user_info.given_name, user_info.family_name].filter(Boolean).join(' ') || null;
}

module.exports = oauth_provider_microsoft;

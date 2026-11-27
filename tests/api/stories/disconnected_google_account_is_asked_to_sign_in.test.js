const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

function mock_google({sub = 'google-sub-123', email = null} = {})
{
    nock('https://oauth2.googleapis.com')
        .post('/token')
        .reply(200, {access_token: 'fake-token'});

    nock('https://www.googleapis.com')
        .get('/oauth2/v3/userinfo')
        .reply(200, {sub, name: 'Test User', picture: null, email, email_verified: email !== null});
}

// Edge case: user signed up using Google, then connected GitHub, then disconnected Google.
// Later, a sign-in with the same Google account makes no second account: its
// address is the first account's, so the person is asked to sign in to that
// one and connect Google again from the profile (matching_email_never_links_a_provider.md).
describe('Disconnected Google account is asked to sign in and connect again | stories', function () {

    beforeEach(function () {
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
    });

    async function sign_in_via_google(client, opts) {
        mock_google(opts);
        await client.get_json_no_redirects('/auth/google');
        const sess = await client.get_session();
        await client.get_json(urlmod('/auth/google/callback', {state: sess.oauth_state, code: 'fake_code'}));
    }

    it('asks the disconnected Google account to sign in and connect it again', async function () {
        // Sign up via Google with email
        await sign_in_via_google(this.client, {sub: 'google-sub-123', email: 'google-user@authwall.test'});
        const status1 = await this.http_get_json('/auth/status');
        const original_uid = status1.user_uid;
        assert.strictEqual(status1.authenticated, true);

        // Connect GitHub (so disconnecting Google leaves another method)
        nock('https://github.com').post('/login/oauth/access_token').reply(200, {
            access_token: 'fake-token', expires_in: 28800, refresh_token: 'ghr_xxx',
            refresh_token_expires_in: 15811200, token_type: 'bearer', scope: 'user:email',
        });
        nock('https://api.github.com').get('/user').reply(200, {id: 9919, name: 'Test', avatar_url: null});
        nock('https://api.github.com').get('/user/emails').reply(200, []);
        await this.mark_confirmed({reason: 'provider_connect', provider: 'oauth_github', subject: '9919'});
        await this.client.get_json_no_redirects('/auth/github?connect=1');
        const sess_gh = await this.client.get_session();
        await this.http_get_json(urlmod('/auth/github/callback', {state: sess_gh.oauth_state, code: 'fake_code'}));
        assert.ok((await this.http_get_json('/auth/status')).providers.find(v => v.type === 'oauth_github'));

        // Disconnect Google
        await this.mark_confirmed({reason: 'provider_disconnect', disconnect: 'oauth_google'});
        await this.http_post_json('/auth/google/disconnect');

        // Sign out
        await this.http_post_json('/auth/sign-out');

        // Sign in again with the same Google account: no second account
        await sign_in_via_google(this.client, {sub: 'google-sub-123', email: 'google-user@authwall.test'});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            error: 'An account already uses this address. Sign in to it, then connect Google from your profile.',
            authenticated: false,
        });
        assert.strictEqual((await db('users')).length, 1);

        // Signed in by GitHub, the owner connects Google again
        nock('https://github.com').post('/login/oauth/access_token').reply(200, {access_token: 'fake-token', token_type: 'bearer', scope: 'user:email'});
        nock('https://api.github.com').get('/user').reply(200, {id: 9919, name: 'Test', avatar_url: null});
        nock('https://api.github.com').get('/user/emails').reply(200, []);
        await this.client.get_json_no_redirects('/auth/github');
        const {oauth_state} = await this.client.get_session();
        await this.http_get_json(urlmod('/auth/github/callback', {state: oauth_state, code: 'fake_code'}));
        // Connecting asks "confirm it is you" as it always did (AW-24).
        await this.mark_confirmed({reason: 'provider_connect', provider: 'oauth_google', subject: 'google-sub-123'});
        mock_google({sub: 'google-sub-123', email: 'google-user@authwall.test'});
        await this.client.get_json_no_redirects('/auth/google?connect=1');
        const connect_session = await this.client.get_session();
        await this.http_get_json(urlmod('/auth/google/callback', {state: connect_session.oauth_state, code: 'fake_code'}));

        const status3 = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status3, {error: null, authenticated: true, user_uid: original_uid});
        assert.ok(status3.providers.find(v => v.type === 'oauth_google' && v.value === 'google-sub-123'));
    });

});

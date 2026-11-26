const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

function mock_google({sub = 'google-sub-123', email = 'shared@example.com'} = {})
{
    nock('https://oauth2.googleapis.com')
        .post('/token')
        .reply(200, {access_token: 'fake-token'});

    nock('https://www.googleapis.com')
        .get('/oauth2/v3/userinfo')
        .reply(200, {sub, name: 'Google User', picture: null, email, email_verified: true});
}

// OAuth login must not attach to an existing local account only because the
// provider returned the same email address.
describe('OAuth account linking by matching email is blocked | stories', function () {

    beforeEach(function () {
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
    });

    it('asks the Google user to sign in to the account that holds the address', async function () {
        const local = await this.add_user({email: 'shared@example.com', password: 'pass123'});

        mock_google({sub: 'google-sub-same-email', email: 'shared@example.com'});
        await this.client.get_json_no_redirects('/auth/google');
        await this.http_get_json(urlmod('/auth/google/callback', {
            code: 'fake_code',
            state: await this.client.get_session().then(v => v.oauth_state),
        }));

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            error: 'An account already uses this address. Sign in to it, then connect Google from your profile.',
            authenticated: false,
        });
        assert.deepStrictEqual((await db('users')).map(v => v.id), [local.user_id]);
        assert.strictEqual(await db('user_identities').where({type: const_user_identity.oauth_google}).first(), undefined);
    });

});

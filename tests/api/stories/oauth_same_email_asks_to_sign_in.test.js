const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

function mock_google({sub, email})
{
    nock('https://oauth2.googleapis.com')
        .post('/token')
        .reply(200, {access_token: 'fake-token'});

    nock('https://www.googleapis.com')
        .get('/oauth2/v3/userinfo')
        .reply(200, {sub, name: 'Google User', picture: null, email, email_verified: true});
}

// See oauth_same_email_asks_to_sign_in.md.
// matching_email_never_links_a_provider.md: "When an OAuth sign-in returns an email that already
// exists locally: Do not link automatically. Ask the user to sign in to the
// existing account." Asked, not given a second account of its own.
describe('Provider sign-in asks to sign in to the account of its address | stories', function () {

    beforeEach(function () {
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
    });

    it('makes no second account', async function () {
        await this.add_user({email: 'shared@example.com', password: 'pass123'});
        const users_before = (await db('users').count({n: '*'}).first()).n;

        mock_google({sub: 'google-sub-same-email', email: 'shared@example.com'});
        await this.client.get_json_no_redirects('/auth/google');
        await this.client.get_json_no_redirects(urlmod('/auth/google/callback', {
            code: 'fake_code',
            state: await this.client.get_session().then(v => v.oauth_state),
        }));

        assert.strictEqual((await db('users').count({n: '*'}).first()).n, users_before);
    });

    it('asks Ann to sign in; she connects Google, and Google signs her in to her account', async function () {
        const ann = await this.add_user({email: 'ann@authwall.test', password: 'anns-pass'});
        const {uid: ann_uid} = await db('users').where({id: ann.user_id}).first('uid');

        await google_sign_in(this, '/auth/google');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            authenticated: false,
            error: 'An account already uses this address. Sign in to it, then connect Google from your profile.',
        });
        assert.deepStrictEqual((await db('users')).map(v => v.id), [ann.user_id]);

        await this.http_post_json('/auth/sign-in', {username: 'ann@authwall.test', password: 'anns-pass'});
        await this.mark_confirmed({reason: 'provider_connect', provider: 'oauth_google', subject: 'ann-google'});
        await google_sign_in(this, '/auth/google?connect=1');
        await this.http_post_json('/auth/sign-out');

        await google_sign_in(this, '/auth/google');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null, user_uid: ann_uid});
        assert.deepStrictEqual((await db('users')).map(v => v.id), [ann.user_id]);
    });

});

// Ann goes through Google, which vouches for her address; `route` starts
// a sign-in or a connect.
async function google_sign_in(test_context, route)
{
    mock_google({sub: 'ann-google', email: 'ann@authwall.test'});
    await test_context.client.get_json_no_redirects(route);
    const {oauth_state} = await test_context.client.get_session();
    await test_context.http_get_json(urlmod('/auth/google/callback', {code: 'fake_code', state: oauth_state}));
}

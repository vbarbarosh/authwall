const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// See provider_return_takes_only_the_state_given_to_it.md.
describe('Provider return takes only the state given to it | stories', function () {

    beforeEach(function () {
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
    });

    afterEach(function () {
        nock.cleanAll();
    });

    it('signs Ann in at GitHub\'s return with the state given to GitHub, Google started in the other tab', async function () {
        await this.client.get_json_no_redirects('/auth/google');
        await this.client.get_json_no_redirects('/auth/github');
        const {oauth_state} = await this.client.get_session();

        mock_github();
        await this.http_get_json(urlmod('/auth/github/callback', {code: 'fake_code', state: oauth_state}));

        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {error: null, authenticated: true});
        assert.deepStrictEqual(status.providers.filter(v => v.type.startsWith('oauth_')).map(v => v.type), ['oauth_github']);
    });

    it('refuses a GitHub return that carries the state given to Google, and makes no account', async function () {
        await this.client.get_json_no_redirects('/auth/github');
        await this.client.get_json_no_redirects('/auth/google');
        const {oauth_state} = await this.client.get_session();

        mock_github();
        await this.http_get_json(urlmod('/auth/github/callback', {code: 'fake_code', state: oauth_state}));

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: 'Invalid OAuth state', authenticated: false});
        assert.deepStrictEqual(await db('users').pluck('id'), []);
    });

    it('refuses it at a connect from the profile too, and links nothing', async function () {
        const {user_id} = await this.sign_in({email: 'ann@authwall.test', password: 'pass1234'});
        await this.client.get_json_no_redirects('/auth/github?connect=1');
        await this.client.get_json_no_redirects('/auth/google?connect=1');
        const {oauth_state} = await this.client.get_session();

        mock_github();
        await this.http_get_json(urlmod('/auth/github/callback', {code: 'fake_code', state: oauth_state}));

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: 'Invalid OAuth state', authenticated: true});
        assert.deepStrictEqual(await db('user_identities').where({user_id}).pluck('type'), [const_user_identity.email]);
    });

    it('keeps the state Google was given for Google\'s own return after the refusal', async function () {
        await this.client.get_json_no_redirects('/auth/google');
        const {oauth_state} = await this.client.get_session();

        mock_github();
        await this.http_get_json(urlmod('/auth/github/callback', {code: 'fake_code', state: oauth_state}));
        mock_google();
        await this.http_get_json(urlmod('/auth/google/callback', {code: 'fake_code', state: oauth_state}));

        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {error: null, authenticated: true});
        assert.deepStrictEqual(status.providers.filter(v => v.type.startsWith('oauth_')).map(v => v.type), ['oauth_google']);
    });

});

function mock_github()
{
    nock('https://github.com').post('/login/oauth/access_token').reply(200, {access_token: 'fake-token', token_type: 'bearer', scope: 'user:email'});
    nock('https://api.github.com').get('/user').reply(200, {id: 41898282, name: 'GitHub User', avatar_url: null});
    nock('https://api.github.com').get('/user/emails').reply(200, [{email: 'ann.gh@example.test', primary: true, verified: true, visibility: 'private'}]);
}

function mock_google()
{
    nock('https://oauth2.googleapis.com').post('/token').reply(200, {access_token: 'fake-token'});
    nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').reply(200, {sub: 'google-sub-ann', name: 'Ann', picture: null, email: 'ann.g@example.test', email_verified: true});
}

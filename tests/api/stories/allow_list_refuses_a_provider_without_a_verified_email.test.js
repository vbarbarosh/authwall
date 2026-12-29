const assert = require('assert');
const config = require('../../../config');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

function mock_google({sub = 'google-sub-123', email = null} = {})
{
    nock('https://oauth2.googleapis.com')
        .post('/token')
        .reply(200, {access_token: 'fake-token'});

    nock('https://www.googleapis.com')
        .get('/oauth2/v3/userinfo')
        .reply(200, {
            sub,
            name: 'Google User',
            picture: null,
            email,
            email_verified: email !== null,
        });
}

function mock_github({id = 41898282, emails = []} = {})
{
    nock('https://github.com')
        .post('/login/oauth/access_token')
        .reply(200, {
            access_token: 'fake-token',
            expires_in: 28800,
            refresh_token: 'ghr_xxx',
            refresh_token_expires_in: 15811200,
            token_type: 'bearer',
            scope: 'user:email',
        });

    nock('https://api.github.com')
        .get('/user')
        .reply(200, {
            id,
            name: 'GitHub User',
            avatar_url: null,
        });

    nock('https://api.github.com')
        .get('/user/emails')
        .reply(200, emails);
}

async function sign_in_via_google(client, opts)
{
    mock_google(opts);
    await client.get_json_no_redirects('/auth/google');
    const sess = await client.get_session();
    await client.get_json(urlmod('/auth/google/callback', {state: sess.oauth_state, code: 'fake_code'}));
}

async function sign_in_via_github(client, opts)
{
    mock_github(opts);
    await client.get_json_no_redirects('/auth/github');
    const sess = await client.get_session();
    await client.get_json(urlmod('/auth/github/callback', {state: sess.oauth_state, code: 'fake_code'}));
}

describe('Allow list refuses a provider without a verified email | stories', function () {

    beforeEach(function () {
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
        config.access.allowed_domains = ['authwall.test'];
        config.access.allowed_emails = [];
        config.access.denied_domains = [];
        config.access.denied_emails = [];
    });

    it('rejects google login when no verified email is provided and access rules are active', async function () {
        await sign_in_via_google(this.client, {email: null});

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            authenticated: false,
            error: 'A verified email is required',
        });
    });

    it('allows google login when the verified email passes the allow-list', async function () {
        await sign_in_via_google(this.client, {email: 'person@authwall.test'});

        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {
            authenticated: true,
            error: null,
        });
        assert.ok(status.providers.find(v => (v.type === 'email') && (v.value === 'person@authwall.test')));
    });

    it('rejects github login when no verified email is provided and access rules are active', async function () {
        await sign_in_via_github(this.client, {emails: []});

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            authenticated: false,
            error: 'A verified email is required',
        });
    });

    it('allows github login by the verified email the allow-list admits, leaving out the one outside it', async function () {
        await sign_in_via_github(this.client, {
            emails: [
                {email: 'person@authwall.test', primary: true, verified: true, visibility: 'public'},
                {email: 'person@blocked.test', primary: false, verified: true, visibility: null},
            ],
        });

        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {
            authenticated: true,
            error: null,
        });
        assert.deepStrictEqual(status.providers.filter(v => v.type === 'email').map(v => v.value), ['person@authwall.test']);
    });

    it('rejects github login when any verified email is denied', async function () {
        config.access.denied_domains = ['blocked.test'];
        await sign_in_via_github(this.client, {
            emails: [
                {email: 'person@authwall.test', primary: true, verified: true, visibility: 'public'},
                {email: 'person@blocked.test', primary: false, verified: true, visibility: null},
            ],
        });

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            authenticated: false,
            error: 'Email domain is not allowed',
        });
    });

    it('rejects github login when no verified email passes the allow-list', async function () {
        await sign_in_via_github(this.client, {
            emails: [
                {email: 'person@blocked.test', primary: true, verified: true, visibility: 'public'},
                {email: 'person@other.test', primary: false, verified: true, visibility: null},
            ],
        });

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            authenticated: false,
            error: 'Email domain is not allowed',
        });
    });
});

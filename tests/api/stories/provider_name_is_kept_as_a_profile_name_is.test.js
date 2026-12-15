const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const NAME_WITH_LINE_BREAKS = 'Security Team\r\n\r\nYour account is locked. Call +1 555 0100.';

// See provider_name_is_kept_as_a_profile_name_is.md. SQLite keeps any length;
// CI runs this on MySQL and PostgreSQL, where a name or a photo address over
// its column failed the sign-up.
describe('Provider name is kept as a profile name is | stories', function () {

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

    it('keeps Bea\'s Google name without its line breaks, in her account and her welcome', async function () {
        mock_google({name: NAME_WITH_LINE_BREAKS});
        assert.partialDeepStrictEqual(await sign_up_with(this, 'google'), {error: null, authenticated: true});

        assert.deepStrictEqual(await db('users').pluck('display_name'), ['Security TeamYour account is locked. Call +1 555 0100.']);
        await this.wait_for_emails(1);
        assert.match(this.sent_emails[0].text, /^Hi Security TeamYour account is locked\. Call \+1 555 0100\.,\n/);
    });

    it('cuts a GitHub name of 300 characters to the 100 a profile keeps, each one whole', async function () {
        mock_github({name: '😀'.repeat(300)});
        assert.partialDeepStrictEqual(await sign_up_with(this, 'github'), {error: null, authenticated: true});

        const [display_name] = await db('users').pluck('display_name');
        assert.strictEqual(display_name, '😀'.repeat(100));
    });

    it('keeps a name of spaces and tabs as no name', async function () {
        mock_google({name: ' \t \t '});
        assert.partialDeepStrictEqual(await sign_up_with(this, 'google'), {error: null, authenticated: true});

        assert.deepStrictEqual(await db('users').pluck('display_name'), [null]);
    });

    it('signs Bea up with no photo when its address is longer than an account keeps', async function () {
        mock_google({picture: `https://lh3.example.test/${'a'.repeat(600)}`});
        assert.partialDeepStrictEqual(await sign_up_with(this, 'google'), {error: null, authenticated: true});

        assert.deepStrictEqual(await db('users').pluck('avatar_url'), [null]);
    });

    it('keeps a photo address that fits, as before', async function () {
        mock_google({picture: 'https://lh3.example.test/bea.jpg'});
        assert.partialDeepStrictEqual(await sign_up_with(this, 'google'), {error: null, authenticated: true});

        assert.deepStrictEqual(await db('users').pluck('avatar_url'), ['https://lh3.example.test/bea.jpg']);
    });

});

async function sign_up_with(ctx, provider)
{
    await ctx.client.get_json_no_redirects(`/auth/${provider}`);
    const {oauth_state} = await ctx.client.get_session();
    await ctx.http_get_json(urlmod(`/auth/${provider}/callback`, {code: 'fake_code', state: oauth_state}));
    return ctx.http_get_json('/auth/status');
}

function mock_google({name = 'Bea', picture = null})
{
    nock('https://oauth2.googleapis.com').post('/token').reply(200, {access_token: 'fake-token'});
    nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').reply(200, {sub: 'google-sub-bea', name, picture, email: 'bea@example.test', email_verified: true});
}

function mock_github({name})
{
    nock('https://github.com').post('/login/oauth/access_token').reply(200, {access_token: 'fake-token', token_type: 'bearer', scope: 'user:email'});
    nock('https://api.github.com').get('/user').reply(200, {id: 41898282, name, avatar_url: null});
    nock('https://api.github.com').get('/user/emails').reply(200, [{email: 'bea@example.test', primary: true, verified: true, visibility: 'private'}]);
}

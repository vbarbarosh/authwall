const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const REFUSED = 'Nothing was connected: press Connect beside the account you want';

// See connect_starts_from_the_profile_alone.md.
describe('A connect starts from the profile alone | stories', function () {

    beforeEach(function () {
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
    });

    afterEach(function () {
        nock.cleanAll();
    });

    it('a link on another site opens Ann\'s profile, told so: Google is not asked, and nothing is connected', async function () {
        await this.sign_in({email: 'ann@corp.test', password: 'anns-pass'});

        assert.deepStrictEqual(await link_open(this, '/auth/google?connect=1'), {status: 302, location: '/auth/profile'});
        assert.strictEqual((await this.client.get_session()).oauth_state, undefined);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: REFUSED});
    });

    it('it leaves alone what waits: her confirmation of another action, and a sign-in on its way at GitHub', async function () {
        await this.sign_in({email: 'ann@corp.test', password: 'anns-pass'});
        await this.http_post_json('/auth/account/remove', {confirmation: 'DELETE'});
        await this.client.provider_start('/auth/github');
        const before = await this.client.get_session();
        assert.strictEqual(before.confirmation.reason, 'account_remove');

        await link_open(this, '/auth/google?connect=1');
        await link_open(this, '/auth/google?connect=1&not_mine=1');
        const {error, ...after} = await this.client.get_session();
        assert.strictEqual(error, REFUSED);
        assert.partialDeepStrictEqual(after, {confirmation: before.confirmation, oauth_state: before.oauth_state, oauth_code_verifier: before.oauth_code_verifier});
    });

    it('with nobody signed in it leads to the sign-in page, not to Google', async function () {
        assert.deepStrictEqual(await link_open(this, '/auth/google?connect=1'), {status: 302, location: '/auth/sign-in'});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Authentication required'});
    });

    it('Connect on her profile goes to Google, and connects the account that comes back', async function () {
        await this.sign_in({email: 'ann@corp.test', password: 'anns-pass'});

        const {status, headers} = await this.client.provider_start('/auth/google/connect');
        const {oauth_state} = await this.client.get_session();
        assert.strictEqual(status, 302);
        const url = new URL(headers.location);
        assert.strictEqual(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
        assert.strictEqual(url.searchParams.get('state'), oauth_state);

        await google_return(this, {sub: 'ann-google', email: 'ann@corp.test'});
        assert.deepStrictEqual(await google_subs(), ['ann-google']);
    });

    it('a form on another site lacks her page\'s token: it is refused, and goes nowhere', async function () {
        assert.strictEqual(await post_refusal(this, {}), 'Authentication required');

        await this.sign_in({email: 'ann@corp.test', password: 'anns-pass'});
        assert.strictEqual(await post_refusal(this, {}), 'Invalid CSRF Token');
        assert.strictEqual(await post_refusal(this, {_csrf: 'made-up'}), 'Invalid CSRF Token');
        assert.strictEqual((await this.client.get_session()).oauth_state, undefined);
    });

    it('the connect she confirmed goes on by its address, for that provider alone, and once', async function () {
        await this.sign_in({email: 'ann@corp.test', password: 'anns-pass'});
        await this.client.provider_start('/auth/google/connect');
        await google_return(this, {sub: 'ann-google', email: 'ann@gmail.test'});
        const {confirmation} = await this.http_get_json('/auth/status');
        assert.strictEqual((await link_open(this, confirmation.next)).location, '/auth/profile');

        await this.confirm();
        assert.strictEqual((await link_open(this, '/auth/github?connect=1')).location, '/auth/profile');
        assert.match((await link_open(this, confirmation.next)).location, /^https:\/\/accounts\.google\.com\//);
        await google_return(this, {sub: 'ann-google', email: 'ann@gmail.test'});
        assert.deepStrictEqual(await google_subs(), ['ann-google']);

        assert.strictEqual((await link_open(this, confirmation.next)).location, '/auth/profile');
    });

});

// Where a link leads the browser that opens it.
async function link_open(ctx, href)
{
    const {status, headers} = await ctx.client.get_json_no_redirects(href).catch(e => e.response);
    return {status, location: headers.location};
}

// What the page says after a post to connect Google that is refused.
async function post_refusal(ctx, fields)
{
    await ctx.client.post_json('/auth/google/connect', fields);
    return (await ctx.http_get_json('/auth/status')).error;
}

// Google sends the browser back, signed in there as this account.
async function google_return(ctx, {sub, email})
{
    nock('https://oauth2.googleapis.com').post('/token').reply(200, {access_token: 'fake-token'});
    nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').reply(200, {sub, name: 'Ann', picture: null, email, email_verified: true});
    const {oauth_state} = await ctx.client.get_session();
    await ctx.http_get_json(urlmod('/auth/google/callback', {code: 'fake_code', state: oauth_state}));
}

async function google_subs()
{
    return db('user_identities').where({type: 'oauth_google'}).pluck('value_normalized');
}

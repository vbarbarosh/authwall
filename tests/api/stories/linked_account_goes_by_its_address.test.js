const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// See linked_account_goes_by_its_address.md.
describe('Linked account goes by its address | stories', function () {

    beforeEach(function () {
        for (const provider of ['google', 'github', 'twitter']) {
            config.flows[provider].enabled = true;
            config.flows[provider].client_id = `mocha_${provider}_client_id`;
            config.flows[provider].client_secret = `mocha_${provider}_client_secret`;
            config.flows[provider].redirect_url = `mocha_${provider}_redirect_url`;
        }
    });

    function sign_in_ann(ctx) {
        return ctx.sign_in({username: 'ann', email: 'ann@home.test', password: 'pass1234'});
    }

    function google_answers(email) {
        nock('https://oauth2.googleapis.com').post('/token').reply(200, {access_token: 'fake-token'});
        nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').reply(200, {sub: '109876543210987654321', name: 'Ann', picture: null, email, email_verified: true});
    }

    // Through the provider and back, as its button does.
    async function round_trip(ctx, provider, params = {}) {
        await ctx.client.get_json_no_redirects(urlmod(`/auth/${provider}`, params));
        const {oauth_state} = await ctx.client.get_session();
        await ctx.http_get_json(urlmod(`/auth/${provider}/callback`, {code: 'fake_code', state: oauth_state}));
    }

    async function connect(ctx, provider, subject) {
        await ctx.mark_confirmed({reason: 'provider_connect', provider: `oauth_${provider}`, subject});
        await round_trip(ctx, provider, {connect: 1});
    }

    async function linked_account(ctx, type) {
        const {providers} = await ctx.http_get_json('/auth/status');
        const {value, provider_email} = providers.find(v => v.type === type);
        return {value, provider_email};
    }

    it('names Ann\'s Google account by the address Google gave, as Google spells it', async function () {
        await sign_in_ann(this);
        google_answers('ann.work@gmail.com');
        await connect(this, 'google', '109876543210987654321');

        assert.deepStrictEqual(await linked_account(this, 'oauth_google'), {value: '109876543210987654321', provider_email: 'ann.work@gmail.com'});
        assert.deepStrictEqual(await linked_account(this, 'email'), {value: 'ann@home.test', provider_email: null});
    });

    it('names it by the new address once she signs in after a change at Google', async function () {
        await sign_in_ann(this);
        google_answers('ann.work@gmail.com');
        await connect(this, 'google', '109876543210987654321');
        google_answers('ann@corp.test');
        await round_trip(this, 'google');

        assert.deepStrictEqual(await linked_account(this, 'oauth_google'), {value: '109876543210987654321', provider_email: 'ann@corp.test'});
    });

    it('leaves an account linked on 1.17.3, which kept no address, its number until her next sign-in with it', async function () {
        await sign_in_ann(this);
        google_answers('ann.work@gmail.com');
        await connect(this, 'google', '109876543210987654321');
        await db('user_identities').where({type: 'oauth_google'}).update({provider_emails: null});
        assert.deepStrictEqual(await linked_account(this, 'oauth_google'), {value: '109876543210987654321', provider_email: null});

        google_answers('ann.work@gmail.com');
        await round_trip(this, 'google');
        assert.deepStrictEqual(await linked_account(this, 'oauth_google'), {value: '109876543210987654321', provider_email: 'ann.work@gmail.com'});
    });

    it('names it by the address as it is kept once she removes that address from her account', async function () {
        await sign_in_ann(this);
        google_answers('ann.work@gmail.com');
        await connect(this, 'google', '109876543210987654321');
        const {uid} = (await this.http_get_json('/auth/status')).providers.find(v => v.value === 'ann.work@gmail.com');
        await this.http_post_json('/auth/email/remove', {uid});
        await this.confirm({password: 'pass1234'});
        await this.http_post_json('/auth/email/remove', {uid});

        assert.deepStrictEqual(await linked_account(this, 'oauth_google'), {value: '109876543210987654321', provider_email: 'annwork@gmail.com'});
    });

    it('names her GitHub account by her primary address there', async function () {
        await sign_in_ann(this);
        nock('https://github.com').post('/login/oauth/access_token').reply(200, {access_token: 'fake-token'});
        nock('https://api.github.com').get('/user').reply(200, {id: 58314420, name: 'Ann', avatar_url: null});
        nock('https://api.github.com').get('/user/emails').reply(200, [
            {email: 'ann@school.test', primary: false, verified: true, visibility: null},
            {email: 'ann@code.test', primary: true, verified: true, visibility: 'private'},
        ]);
        await connect(this, 'github', '58314420');

        assert.deepStrictEqual(await linked_account(this, 'oauth_github'), {value: '58314420', provider_email: 'ann@code.test'});
    });

    it('leaves her X account, which gave no address, its number', async function () {
        await sign_in_ann(this);
        nock('https://api.x.com').post('/2/oauth2/token').reply(200, {access_token: 'fake-token'});
        nock('https://api.x.com').get('/2/users/me').query(true).reply(200, {data: {id: '1234567890', name: 'Ann', username: 'ann'}});
        await connect(this, 'twitter', '1234567890');

        assert.deepStrictEqual(await linked_account(this, 'oauth_twitter'), {value: '1234567890', provider_email: null});
    });

});

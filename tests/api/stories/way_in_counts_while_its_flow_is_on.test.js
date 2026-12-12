const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const nock = require('nock').default;
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// See way_in_counts_while_its_flow_is_on.md.
describe('A way in counts only while its flow is on | stories', function () {

    beforeEach(function () {
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.client_secret = 'mocha_google_client_secret';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
    });

    afterEach(function () {
        nock.cleanAll();
    });

    // Bea signs up with Google, which vouches for her address.
    async function bea_signs_up_with_google(ctx) {
        nock('https://oauth2.googleapis.com').post('/token').reply(200, {access_token: 'fake-token'});
        nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').reply(200, {sub: 'bea-google', name: 'Bea', picture: null, email: 'bea@authwall.test', email_verified: true});
        await ctx.client.get_json_no_redirects('/auth/google');
        const {oauth_state} = await ctx.client.get_session();
        await ctx.client.get_json(urlmod('/auth/google/callback', {state: oauth_state, code: 'fake_code'}));
        return ways_stored(ctx);
    }

    async function link_provider(user_id, type) {
        const now = new Date();
        await db('user_identities').insert({uid: random_uid_user_identity(), user_id, type, value: 'linked', value_normalized: 'linked', created_at: now, updated_at: now, verified_at: now});
    }

    async function ways_stored(ctx) {
        const status = await ctx.http_get_json('/auth/status');
        return status.providers.map(v => v.type).sort();
    }

    async function disconnect_google(ctx) {
        await ctx.mark_confirmed({reason: 'provider_disconnect', disconnect: 'oauth_google'});
        await ctx.http_post_json('/auth/google/disconnect');
        return (await ctx.http_get_json('/auth/status')).error;
    }

    async function remove_address(ctx) {
        await ctx.mark_confirmed({reason: 'email_remove'});
        await ctx.http_post_json('/auth/email/remove');
        return (await ctx.http_get_json('/auth/status')).error;
    }

    it('Google is the only flow: Bea\'s address signs nobody in, and Google stays', async function () {
        assert.deepStrictEqual(await bea_signs_up_with_google(this), ['email', 'oauth_google']);
        config.flows.password.enabled = false;
        config.flows.magic_link.enabled = false;

        assert.strictEqual(await disconnect_google(this), 'Cannot disconnect Google: it is your only sign-in method');
        assert.deepStrictEqual(await ways_stored(this), ['email', 'oauth_google']);
    });

    it('with magic links on, her address is a way in and Google goes', async function () {
        await bea_signs_up_with_google(this);
        config.flows.password.enabled = false;
        config.flows.magic_link.enabled = true;

        assert.strictEqual(await disconnect_google(this), null);
        assert.deepStrictEqual(await ways_stored(this), ['email']);
    });

    it('Gil has a username, a password and Google: with the password flow off Google stays, with it on Google goes', async function () {
        const {user_id} = await this.sign_in({username: 'gil', password: 'gils-pass'});
        await link_provider(user_id, const_user_identity.oauth_google);

        config.flows.password.enabled = false;
        assert.strictEqual(await disconnect_google(this), 'Cannot disconnect Google: it is your only sign-in method');
        assert.deepStrictEqual(await ways_stored(this), ['oauth_google', 'username']);

        config.flows.password.enabled = true;
        assert.strictEqual(await disconnect_google(this), null);
        assert.deepStrictEqual(await ways_stored(this), ['username']);
    });

    it('Vera has her address, a password and GitHub: with GitHub off her address stays, with it on the address goes', async function () {
        config.confirm_email.required = false;
        const {user_id} = await this.sign_in({email: 'vera@authwall.test', password: 'veras-pass', verified: true});
        await link_provider(user_id, const_user_identity.oauth_github);

        config.flows.github.enabled = false;
        assert.strictEqual(await remove_address(this), 'Cannot remove email: it is your only sign-in method');
        assert.deepStrictEqual(await ways_stored(this), ['email', 'oauth_github']);

        config.flows.github.enabled = true;
        assert.strictEqual(await remove_address(this), null);
        assert.deepStrictEqual(await ways_stored(this), ['oauth_github']);
    });

});

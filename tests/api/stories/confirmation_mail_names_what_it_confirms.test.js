const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const nock = require('nock').default;
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const ANOTHER_ACTION = 'Nothing was confirmed: the code you were sent is for another action, send a new one';

// See confirmation_mail_names_what_it_confirms.md.
describe('The confirmation mail names what its code confirms | stories', function () {

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
        config.confirm_email.required = false;
    });

    async function ann_sign_in(ctx) {
        await ctx.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass-123'});
        ctx.sent_emails.splice(0);
    }

    // The mail the last action sent, out of the box.
    async function mail_take(ctx) {
        await ctx.wait_for_emails(1);
        return ctx.sent_emails.splice(0)[0];
    }

    // Ann comes back from GitHub with an account of hers under another address.
    async function github_connect(ctx) {
        nock('https://github.com').post('/login/oauth/access_token').reply(200, {access_token: 'fake-token', token_type: 'bearer', scope: 'user:email'});
        nock('https://api.github.com').get('/user').reply(200, {id: 777, name: null, avatar_url: null});
        nock('https://api.github.com').get('/user/emails').reply(200, [{email: 'ann.home@home.test', primary: true, verified: true, visibility: 'private'}]);
        await ctx.client.get_json_no_redirects('/auth/github?connect=1');
        const {oauth_state} = await ctx.client.get_session();
        await ctx.http_get_json(urlmod('/auth/github/callback', {state: oauth_state, code: 'fake_code'}));
    }

    async function confirm_with(ctx, code) {
        await ctx.http_post_json('/auth/confirm', {...await ctx.confirmation_shown(), code});
        return ctx.http_get_json('/auth/status');
    }

    // The minute in which no second code is mailed is over.
    async function minute_pass() {
        await db('confirm_codes').update({created_at: new Date(Date.now() - 61*1000)});
    }

    it('a GitHub account to connect: by its name alone, not the address it came with', async function () {
        await ann_sign_in(this);
        await github_connect(this);
        const {text} = await mail_take(this);
        assert.match(text, /asked to connect a GitHub account\./);
        assert.doesNotMatch(text, /ann\.home@home\.test/);
    });

    it('a provider to disconnect', async function () {
        await ann_sign_in(this);
        const now = new Date();
        const {id: user_id} = await db('users').first('id');
        await db('user_identities').insert({uid: random_uid_user_identity(), user_id, type: const_user_identity.oauth_github, value: '777', value_normalized: '777', created_at: now, updated_at: now, verified_at: now});
        await this.http_post_json('/auth/github/disconnect');
        assert.match((await mail_take(this)).text, /asked to disconnect a GitHub account\./);
    });

    it('a personal access token', async function () {
        await ann_sign_in(this);
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        assert.match((await mail_take(this)).text, /asked to create a personal access token\./);
    });

    it('an address to remove', async function () {
        await ann_sign_in(this);
        await this.http_post_json('/auth/email/remove');
        assert.match((await mail_take(this)).text, /asked to remove an email address\./);
    });

    it('a first password', async function () {
        await ann_sign_in(this);
        await db('users').update({password_hash: null});
        await this.http_post_json('/auth/change-password', {password: 'new-pass-123', password_confirm: 'new-pass-123'});
        assert.match((await mail_take(this)).text, /asked to set a password\./);
    });

    it('the account to remove', async function () {
        await ann_sign_in(this);
        await this.http_post_json('/auth/account/remove', {confirmation: 'DELETE'});
        assert.match((await mail_take(this)).text, /asked to remove your account\./);
    });

    it('nothing, when no action waits', async function () {
        await ann_sign_in(this);
        await this.http_post_json('/auth/confirm/request');
        assert.match((await mail_take(this)).text, /asked to confirm it is you\./);
    });

    it('the code confirms that action alone: a token asked for within the same minute waits for a mail of its own', async function () {
        await ann_sign_in(this);
        await this.http_post_json('/auth/email/remove');
        const removal = await mail_take(this);
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        const status = await confirm_with(this, removal.placeholders.code);
        assert.strictEqual(status.confirmed, false);
        assert.strictEqual(status.error, ANOTHER_ACTION);
        assert.strictEqual(status.confirmation.reason, 'pat_create');

        await minute_pass();
        await this.http_post_json('/auth/confirm/request');
        const token = await mail_take(this);
        assert.match(token.text, /asked to create a personal access token\./);
        assert.strictEqual((await confirm_with(this, token.placeholders.code)).confirmed, true);
        assert.match((await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'})).token, /^awp_/);
    });

    it('the same action asked again within the minute takes the code already sent', async function () {
        await ann_sign_in(this);
        await this.http_post_json('/auth/personal-access-tokens', {label: 'c'});
        const {placeholders} = await mail_take(this);
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        assert.strictEqual((await confirm_with(this, placeholders.code)).confirmed, true);
    });

    it('a code mailed before the upgrade confirms what waits', async function () {
        await ann_sign_in(this);
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        const {placeholders} = await mail_take(this);
        await this.client.add_to_session({confirm_code_words: undefined});
        assert.strictEqual((await confirm_with(this, placeholders.code)).confirmed, true);
    });

});

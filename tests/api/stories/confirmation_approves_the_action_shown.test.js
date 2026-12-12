const assert = require('assert');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const CHANGED = 'Nothing was confirmed: another action is now waiting, check what it is before you confirm';
const GONE = 'Nothing was confirmed: the action is no longer waiting, start it again';

// See confirmation_approves_the_action_shown.md.
describe('A confirmation approves the action the owner was shown | stories', function () {

    beforeEach(function () {
        config.flows.password.min_password_length = 4;
        config.personal_access_tokens.enabled = true;
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
    });

    // The ask Ann's confirm page shows: the one of the status it was drawn from.
    async function ask_shown(ctx) {
        const status = await ctx.http_get_json('/auth/status');
        return status.confirmation;
    }

    // Ann gives her proof under the ask her page showed, as the page posts it.
    async function confirm_shown(ctx, shown, proof) {
        const fields = shown ? {confirmation_uid: shown.uid, ...proof} : proof;
        await ctx.http_post_json('/auth/confirm', fields);
        return ctx.http_get_json('/auth/status');
    }

    // One request from whoever holds a copy of Ann's session cookie.
    async function post_from_a_copy(ctx, url, fields) {
        const owner = ctx.client.cookies;
        ctx.client.cookies = new Map(owner);
        try {
            return await ctx.http_post_json(url, fields);
        }
        finally {
            ctx.client.cookies = owner;
        }
    }

    // Starts a sign-in with Google and returns the state it waits for.
    async function google_start(ctx, route) {
        await ctx.client.get_json_no_redirects(route);
        const session = await ctx.client.get_session();
        return session.oauth_state;
    }

    // Comes back from Google as the given account.
    async function google_return(ctx, state, sub) {
        nock('https://oauth2.googleapis.com').post('/token').reply(200, {access_token: 'fake-token'});
        nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').reply(200, {sub, name: 'Google User', picture: null, email: null, email_verified: false});
        await ctx.client.get_json_no_redirects(urlmod('/auth/google/callback', {state, code: 'fake_code'})).catch(e => e.response);
    }

    it('Ann\'s password under the removal she was shown does not approve the token a copy of her session asked for meanwhile', async function () {
        await this.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass'});
        await this.http_post_json('/auth/email/remove', {});
        const shown = await ask_shown(this);
        assert.strictEqual(shown.reason, 'email_remove');

        await post_from_a_copy(this, '/auth/personal-access-tokens', {label: 'mine'});
        const status = await confirm_shown(this, shown, {password: 'anns-pass'});
        assert.strictEqual(status.confirmed, false);
        assert.strictEqual(status.error, CHANGED);
        // Her page shows the action that waits now.
        assert.strictEqual(status.confirmation.reason, 'pat_create');

        await post_from_a_copy(this, '/auth/personal-access-tokens', {label: 'mine'});
        assert.strictEqual((await db('personal_access_tokens')).length, 0);
        assert.strictEqual((await db('auth_events').where({event_type: 'identity_confirmed', event_status: 'success'})).length, 0);
    });

    it('the action shown goes through, once: Ann starts her removal again, confirms it, and her address is removed', async function () {
        await this.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass'});
        await this.http_post_json('/auth/email/remove', {});
        await post_from_a_copy(this, '/auth/personal-access-tokens', {label: 'mine'});

        await this.http_post_json('/auth/email/remove', {});
        const shown = await ask_shown(this);
        assert.strictEqual(shown.reason, 'email_remove');
        const status = await confirm_shown(this, shown, {password: 'anns-pass'});
        assert.strictEqual(status.error, null);
        assert.strictEqual(status.confirmed, true);

        // The copy's token is not what she confirmed; her removal is.
        await post_from_a_copy(this, '/auth/personal-access-tokens', {label: 'mine'});
        assert.strictEqual((await db('personal_access_tokens')).length, 0);
        await this.http_post_json('/auth/email/remove', {});
        assert.strictEqual((await db('user_identities').where({type: 'email'})).length, 0);
    });

    it('a page that showed no action approves none: an ask that arrived after the page was drawn is refused', async function () {
        await this.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass'});
        assert.strictEqual(await ask_shown(this), null);

        await post_from_a_copy(this, '/auth/personal-access-tokens', {label: 'mine'});
        const status = await confirm_shown(this, null, {password: 'anns-pass'});
        assert.strictEqual(status.confirmed, false);
        assert.strictEqual(status.error, CHANGED);
    });

    it('a sign-in again with Google approves the action shown when Ann left for Google, and no other', async function () {
        const state = await google_start(this, '/auth/google');
        await google_return(this, state, 'ann-google');
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        const shown = await ask_shown(this);
        assert.strictEqual(shown.reason, 'pat_create');

        // While Ann is at Google, the copy asks to remove her account.
        const confirm_state = await google_start(this, urlmod('/auth/google', {confirm: 1, confirmation_uid: shown.uid}));
        await post_from_a_copy(this, '/auth/account/remove', {confirmation: 'DELETE'});
        await google_return(this, confirm_state, 'ann-google');

        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.confirmed, false);
        assert.strictEqual(status.error, CHANGED);
        await post_from_a_copy(this, '/auth/account/remove', {confirmation: 'DELETE'});
        assert.strictEqual((await db('users')).length, 1);
    });

    it('a sign-in again with Google approves the action shown', async function () {
        const state = await google_start(this, '/auth/google');
        await google_return(this, state, 'ann-google');
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        const shown = await ask_shown(this);

        const confirm_state = await google_start(this, urlmod('/auth/google', {confirm: 1, confirmation_uid: shown.uid}));
        await google_return(this, confirm_state, 'ann-google');
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
        assert.match((await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'})).token, /^awp_/);
    });

    it('a "Sign in again" link that names no action approves none while one waits', async function () {
        const state = await google_start(this, '/auth/google');
        await google_return(this, state, 'ann-google');
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});

        const confirm_state = await google_start(this, urlmod('/auth/google', {confirm: 1}));
        await google_return(this, confirm_state, 'ann-google');
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.confirmed, false);
        assert.strictEqual(status.error, CHANGED);
        assert.strictEqual((await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'})).token, undefined);
    });

    it('an ask waits ten minutes: left longer, it is shown no more and a proof under it approves nothing (AW-89)', async function () {
        await this.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass'});
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        const shown = await ask_shown(this);
        assert.ok(!Number.isNaN(Date.parse(shown.asked_at)));

        await this.client.add_to_session({confirmation: {...shown, asked_at: new Date(Date.now() - 11*60*1000).toJSON()}});
        assert.strictEqual(await ask_shown(this), null);
        const status = await confirm_shown(this, shown, {password: 'anns-pass'});
        assert.strictEqual(status.confirmed, false);
        assert.strictEqual(status.error, GONE);
    });

    it('a code confirms in the browser that asked for it, not in another one signed in to the account (AW-88)', async function () {
        await this.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass'});
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        const shown = await ask_shown(this);
        await this.wait_for_emails(1);
        const {code} = this.sent_emails.find(v => v.name === const_email.confirm_code).placeholders;

        // Another browser, signed in to the account, with an ask of its own.
        const laptop = this.client.cookies;
        this.client.cookies = new Map();
        await this.http_post_json('/auth/sign-in', {username: 'ann', password: 'anns-pass'});
        await this.http_post_json('/auth/email/remove', {});
        const other = await confirm_shown(this, await ask_shown(this), {code});
        assert.strictEqual(other.confirmed, false);
        assert.strictEqual(other.error, 'Invalid or expired code');

        this.client.cookies = laptop;
        const status = await confirm_shown(this, shown, {code});
        assert.strictEqual(status.error, null);
        assert.strictEqual(status.confirmed, true);
    });

});

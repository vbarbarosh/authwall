const activity_summary_args_parse = require('../../../src/helpers/render/activity_summary_args_parse');
const activity_summary_events_load = require('../../../src/helpers/render/activity_summary_events_load');
const assert = require('assert');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const wait_for_email = require('../../wait_for_email');

// See account_mail_goes_to_the_primary_address.md.
describe('Account mail goes to the primary address | stories', function () {

    beforeEach(function () {
        config.flows.password.min_password_length = 4;
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
    });

    it('mails Ann at her new address once she changed it, not at her Google\'s', async function () {
        await this.sign_in({username: 'ann', email: 'ann@old.test', password: 'anns-pass'});
        await connect_google(this, 'ann@gmail.test');
        await change_email(this, 'ann@new.test');
        this.sent_emails.splice(0);

        await this.http_post_json('/auth/sign-out', {});
        await this.http_post_json('/auth/sign-in', {username: 'ann', password: 'anns-pass'});
        await this.wait_for_emails(1);
        await this.http_post_json('/auth/change-password', {current_password: 'anns-pass', password: 'anns-new-pass', password_confirm: 'anns-new-pass'});
        await this.wait_for_emails(2);

        const {providers} = await this.http_get_json('/auth/status');
        assert.deepStrictEqual(providers.filter(v => v.primary_at).map(v => v.value), ['ann@new.test']);
        assert.deepStrictEqual(this.sent_emails.map(v => [v.name, v.to]), [
            [const_email.new_sign_in, 'ann@new.test'],
            [const_email.password_changed_from_profile, 'ann@new.test'],
        ]);
    });

    it('names Ann in the activity summary by her primary address', async function () {
        const {user_id} = await this.sign_in({username: 'ann', email: 'ann@old.test', password: 'anns-pass'});
        await connect_google(this, 'ann@gmail.test');
        await change_email(this, 'ann@new.test');

        const events = await activity_summary_events_load(activity_summary_args_parse(['day'], new Date(Date.now() + 1000)));
        const names = new Set(events.filter(v => v.user_id === user_id).map(v => v.user_email));
        assert.deepStrictEqual(Array.from(names), ['ann@new.test']);
    });

    it('writes to an account with no primary address as before, at its pending one', async function () {
        await this.http_post_json('/auth/sign-up', {email: 'nina@corp.test', password: 'ninas-pass', password_confirm: 'ninas-pass'});
        await this.wait_for_emails(1);

        assert.deepStrictEqual(await db('user_identities').whereNotNull('primary_at'), []);
        assert.deepStrictEqual(this.sent_emails.map(v => v.to), ['nina@corp.test']);
    });

});

// Ann's Google account, under an address of its own, connected from the
// profile: the address joins the account.
async function connect_google(ctx, email)
{
    await ctx.mark_confirmed({reason: 'provider_connect', provider: 'oauth_google', subject: 'ann-google'});
    nock('https://oauth2.googleapis.com').post('/token').reply(200, {access_token: 'fake-token'});
    nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').reply(200, {sub: 'ann-google', name: 'Ann', picture: null, email, email_verified: true});
    await ctx.client.provider_start('/auth/google/connect');
    const {oauth_state} = await ctx.client.get_session();
    await ctx.http_get_json(urlmod('/auth/google/callback', {state: oauth_state, code: 'fake_code'}));
}

// The account's email changed: the primary address approves, the new one
// confirms, and the old one hears of it.
async function change_email(ctx, email)
{
    await ctx.http_post_json(config.pages.email_change_request, {email});
    await ctx.approve_email_change();
    const {token} = ctx.sent_emails.find(v => v.to === email).placeholders;
    await ctx.open_link(urlmod(config.pages.email_change_confirm, {token}));
    await wait_for_email(ctx.sent_emails, const_email.email_changed);
}

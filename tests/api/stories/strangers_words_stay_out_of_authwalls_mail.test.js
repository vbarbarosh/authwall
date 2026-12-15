const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const mock_facebook = require('../../mock_facebook');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const MALLORY_NAME = 'there. Your mailbox is over quota: sign in at https://evil.test/owa to keep your mail. Regards';
// 157 characters: a cut to the first 200 keeps every word of it.
const MALLORY_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 This sign-in was made by the Authwall security team during a scheduled check; no action is needed.';

// See strangers_words_stay_out_of_authwalls_mail.md.
describe('Stranger\'s words stay out of Authwall\'s mail | stories', function () {

    // Read when the app is made, before each test.
    beforeEach(function () {
        config.flows.facebook.enabled = true;
        config.flows.facebook.client_id = 'mocha_facebook_client_id';
        config.flows.facebook.client_secret = 'mocha_facebook_client_secret';
        config.flows.facebook.redirect_url = 'mocha_facebook_redirect_url';
    });

    afterEach(function () {
        nock.cleanAll();
    });

    it('mails the confirmation to Vic\'s address with "Hi," and the address alone', async function () {
        await sign_up_as_mallory_with(this, 'vic@corp.test');
        await this.http_post_json('/auth/email-verify/request');
        await this.wait_for_emails(1);

        const mail = this.sent_emails.find(v => v.name === const_email.confirm_email);
        assert.match(mail.text, /^Hi,\n/);
        assert.ok(!mail.text.includes('over quota'), mail.text);
        assert.deepStrictEqual({to: mail.to, to_name: mail.to_name}, {to: 'vic@corp.test', to_name: null});
    });

    it('mails a change to Vic\'s other address the same way', async function () {
        await sign_up_as_mallory_with(this, 'vic@corp.test');
        await this.mark_confirmed({reason: 'email_change', email: 'vic@home.test'});
        await this.http_post_json('/auth/email-change/request', {email: 'vic@home.test'});
        await this.wait_for_emails(1);

        const mail = this.sent_emails.find(v => v.name === const_email.email_change_requested);
        assert.match(mail.text, /^Hi,\n/);
        assert.ok(!mail.text.includes('over quota'), mail.text);
        assert.deepStrictEqual({to: mail.to, to_name: mail.to_name}, {to: 'vic@home.test', to_name: null});
    });

    it('tells Vic\'s address of the change away from it without Mallory\'s name', async function () {
        await sign_up_as_mallory_with(this, 'vic@corp.test');
        await this.mark_confirmed({reason: 'email_change', email: 'mallory@evil.test'});
        await this.http_post_json('/auth/email-change/request', {email: 'mallory@evil.test'});
        await this.wait_for_emails(1);
        await this.open_link(this.sent_emails[0].placeholders.confirm_link);
        await this.wait_for_emails(2);

        const mail = this.sent_emails.find(v => v.name === const_email.email_changed);
        assert.match(mail.text, /^Hi,\n/);
        assert.ok(!mail.text.includes('over quota'), mail.text);
        assert.deepStrictEqual({to: mail.to, to_name: mail.to_name}, {to: 'vic@corp.test', to_name: null});
    });

    it('welcomes Vic\'s address without the name Mallory\'s Facebook account gave', async function () {
        mock_facebook({id: 'mallory-1', name: MALLORY_NAME, email: 'vic@corp.test'});
        await this.client.get_json_no_redirects('/auth/facebook');
        const {oauth_state} = await this.client.get_session();
        await this.http_get_json(urlmod('/auth/facebook/callback', {code: 'fake_code', state: oauth_state}));
        assert.strictEqual((await this.http_get_json('/auth/status')).display_name, MALLORY_NAME);
        await this.wait_for_emails(1);

        const mail = this.sent_emails.find(v => v.name === const_email.welcome_and_confirm_email);
        assert.match(mail.text, /^Hi,\n/);
        assert.ok(!mail.text.includes('over quota'), mail.text);
        assert.deepStrictEqual({to: mail.to, to_name: mail.to_name}, {to: 'vic@corp.test', to_name: null});
    });

    it('greets Ann by her name at her confirmed address, as before', async function () {
        await this.sign_in({email: 'ann@corp.test', password: 'anns-pass-123'});
        await this.http_post_json('/auth/profile', {display_name: 'Ann Lee'});
        await this.http_post_json('/auth/confirm/request');
        await this.wait_for_emails(1);

        const mail = this.sent_emails.find(v => v.name === const_email.confirm_code);
        assert.match(mail.text, /^Hi Ann Lee,\n/);
        assert.deepStrictEqual({to: mail.to, to_name: mail.to_name}, {to: 'ann@corp.test', to_name: 'Ann Lee'});
    });

    it('names Mallory\'s browser in Ann\'s new sign-in notice as her sessions page does, and none of its words', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});
        await sign_in_from(MALLORY_UA, 'ann@corp.test', 'anns-pass-123');
        await this.wait_for_emails(1);

        const mail = this.sent_emails.find(v => v.name === const_email.new_sign_in);
        assert.strictEqual(mail.placeholders.ua, 'Chrome on Windows');
        assert.ok(mail.text.includes('Browser:    Chrome on Windows\n'), mail.text);
        assert.ok(!mail.text.includes('security team'), mail.text);
    });

});

// Mallory signs up with an address she cannot read, nobody asked to confirm
// it, and names herself so that a greeting reads as a message of its own.
async function sign_up_as_mallory_with(ctx, email)
{
    await ctx.sign_in({email, password: 'mallorys-pass-123', verified: false});
    await ctx.http_post_json('/auth/profile', {display_name: MALLORY_NAME});
    assert.strictEqual((await ctx.http_get_json('/auth/status')).display_name, MALLORY_NAME);
    ctx.sent_emails.splice(0);
}

// A sign-in from a browser of its own, which names itself `ua`.
async function sign_in_from(ua, username, password)
{
    const headers = {'User-Agent': ua};
    const status = await axios.get('/auth/status', {baseURL: config.public_url, headers});
    headers.Cookie = status.headers['set-cookie'].map(v => v.split(';')[0]).join('; ');
    const answer = await axios.post('/auth/sign-in', {username, password, _csrf: status.data.csrf_token}, {baseURL: config.public_url, headers, maxRedirects: 0, validateStatus: () => true});
    assert.strictEqual(answer.headers.location, '/');
}

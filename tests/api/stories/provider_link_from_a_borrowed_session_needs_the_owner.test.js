const assert = require('assert');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const mock_facebook = require('../../mock_facebook');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// AW-24: see provider_link_from_a_borrowed_session_needs_the_owner.md.
describe('Provider link from a borrowed session needs the owner | stories', function () {

    beforeEach(function () {
        config.flows.password.min_password_length = 4;
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
        config.flows.facebook.enabled = true;
        config.flows.facebook.client_id = 'mocha_facebook_client_id';
        config.flows.facebook.client_secret = 'mocha_facebook_client_secret';
        config.flows.facebook.redirect_url = 'mocha_facebook_redirect_url';
    });

    async function google_callback(ctx, route, {sub, email}) {
        nock('https://oauth2.googleapis.com').post('/token').reply(200, {access_token: 'fake-token'});
        nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').reply(200, {sub, name: 'Google User', picture: null, email, email_verified: true});
        await ctx.client.get_json_no_redirects(route);
        const sess = await ctx.client.get_session();
        await ctx.http_get_json(urlmod('/auth/google/callback', {state: sess.oauth_state, code: 'fake_code'}));
    }

    async function google_subs() {
        return db('user_identities').where({type: 'oauth_google'}).pluck('value_normalized');
    }

    it('the attacker\'s Google account never signs in as Mocha', async function () {
        await this.sign_in({username: 'mocha', email: 'mocha@authwall.test', password: 'pass123'});
        const mocha = await this.client.get_session();

        // 1. A borrowed session connects the attacker's own Google account:
        // nothing is linked, and a code goes to Mocha's primary address.
        await google_callback(this, '/auth/google?connect=1', {sub: 'attacker-google', email: 'attacker@gmail.test'});
        assert.deepStrictEqual(await google_subs(), [], 'the attacker\'s Google account was linked without confirmation');
        await this.wait_for_emails(1);
        assert.ok(this.sent_emails.some(v => (v.to === 'mocha@authwall.test') && v.placeholders?.code), 'no code was mailed to the primary address');

        // 2. Mocha resets the password from a fresh browser.
        this.client.cookies.clear();
        const before = this.sent_emails.length;
        await this.http_post_json('/auth/password-reset/request', {email: 'mocha@authwall.test'});
        await this.wait_for_emails(before + 1);
        const {token} = this.sent_emails.find(v => v.name === const_email.password_reset).placeholders;
        await this.http_post_json('/auth/password-reset/confirm', {token, password: 'pass456', password_confirm: 'pass456'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);

        // 3. The attacker comes back through Google.
        this.client.cookies.clear();
        await google_callback(this, '/auth/google', {sub: 'attacker-google', email: 'attacker@gmail.test'});
        const attacker = await this.client.get_session();
        assert.notStrictEqual(attacker?.user_uid, mocha.user_uid, 'the attacker is signed in as Mocha');
    });

    it('links a Google account that returns the primary address at once', async function () {
        await this.sign_in({username: 'mocha', email: 'mocha@authwall.test', password: 'pass123'});

        await google_callback(this, '/auth/google?connect=1', {sub: 'mocha-google', email: 'mocha@authwall.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
        assert.deepStrictEqual(await google_subs(), ['mocha-google']);
    });

    it('links the owner\'s own Google account under another address once the owner confirms', async function () {
        await this.sign_in({username: 'mocha', email: 'mocha@authwall.test', password: 'pass123'});

        await google_callback(this, '/auth/google?connect=1', {sub: 'mocha-google', email: 'mocha@gmail.test'});
        assert.deepStrictEqual(await google_subs(), []);
        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status.confirmation, {next: '/auth/google?connect=1', reason: 'provider_connect', provider: 'oauth_google', subject: 'mocha-google', provider_emails: ['mocha@gmail.test']});
        assert.strictEqual(status.confirmed, false);

        await this.wait_for_emails(1);
        const {code} = this.sent_emails.find(v => v.name === const_email.confirm_code).placeholders;
        await this.http_post_json('/auth/confirm', {...await this.confirmation_shown(), code});
        await google_callback(this, status.confirmation.next, {sub: 'mocha-google', email: 'mocha@gmail.test'});

        assert.deepStrictEqual(await google_subs(), ['mocha-google']);
        assert.strictEqual((await this.http_get_json('/auth/status')).confirmation, null);
    });

    it('asks again when Google comes back with another account than the one confirmed (AW-108)', async function () {
        await this.sign_in({username: 'mocha', email: 'mocha@authwall.test', password: 'pass123'});
        await google_callback(this, '/auth/google?connect=1', {sub: 'mocha-google', email: 'mocha@gmail.test'});
        await this.wait_for_emails(1);
        const {code} = this.sent_emails.find(v => v.name === const_email.confirm_code).placeholders;
        await this.http_post_json('/auth/confirm', {...await this.confirmation_shown(), code});

        // Before the flow comes back, the browser's Google session is someone
        // else's: the confirmation was for Mocha's account, not this one.
        await google_callback(this, '/auth/google?connect=1', {sub: 'other-google', email: 'other@gmail.test'});
        assert.deepStrictEqual(await google_subs(), []);
        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status.confirmation, {reason: 'provider_connect', subject: 'other-google', provider_emails: ['other@gmail.test']});
        assert.deepStrictEqual(status.confirmed_with, []);
    });

    it('asks for confirmation for Facebook even when it returns the primary address', async function () {
        await this.sign_in({username: 'mocha', email: 'test@example.com', password: 'pass123'});

        mock_facebook();
        await this.client.get_json_no_redirects('/auth/facebook?connect=1');
        const sess = await this.client.get_session();
        await this.http_get_json(urlmod('/auth/facebook/callback', {state: sess.oauth_state, code: 'fake_code'}));

        assert.deepStrictEqual(await db('user_identities').where({type: 'oauth_facebook'}).pluck('value'), []);
        assert.strictEqual((await this.http_get_json('/auth/status')).confirmation.provider, 'oauth_facebook');
    });

});

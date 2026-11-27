const assert = require('assert');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const MINUTE = 60*1000;

// See an_old_sign_in_signs_in_again_at_verify.md. The page's part, the
// button under the answer and the way it builds sign-in's return, is
// tests/playwright/add-email-sign-in-again.spec.js.
describe('An old sign-in signs in again at verify | stories', function () {

    beforeEach(function () {
        config.confirm_email.required = true;
    });

    it('Sam, signed in twenty minutes ago, signs out, signs in, comes back to the page and adds his address', async function () {
        await this.http_post_json('/auth/sign-up', {username: 'sam', password: 'sams-pass-1234', password_confirm: 'sams-pass-1234'});
        await db('sessions').update({created_at: new Date(Date.now() - 20*MINUTE)});

        const held = await this.client.get_json_no_redirects('/private/page');
        const verify_page = held.headers.location;
        assert.strictEqual(verify_page, urlmod(config.pages.email_verify_request, {return: '/private/page'}));

        await this.http_post_json('/auth/email/add', {email: 'sam@authwall.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Sign in again before adding an email');
        assert.deepStrictEqual(this.sent_emails, []);

        // Sign in again: the page signs out, then opens sign-in with itself as the return.
        await this.http_post_json('/auth/sign-out');
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);
        const {csrf_token} = await this.http_get_json('/auth/status');
        const signed_in = await this.client.post_json_no_redirects(urlmod(config.pages.sign_in, {return: verify_page}), {username: 'sam', password: 'sams-pass-1234', _csrf: csrf_token});
        assert.strictEqual(signed_in.headers.location, verify_page);

        await this.http_post_json('/auth/email/add', {email: 'sam@authwall.test'});
        await this.wait_for_emails(1);
        const mail = this.sent_emails[0];
        assert.strictEqual(mail.to, 'sam@authwall.test');
        assert.strictEqual(mail.name, const_email.confirm_email);

        const link = new URL(mail.placeholders.link);
        await this.open_link(link.pathname + link.search);
        assert.strictEqual((await this.client.get_json_no_redirects('/private/page')).status, 200);
    });

    it('signing out is open to an account held there, and nothing is added by it', async function () {
        await this.http_post_json('/auth/sign-up', {username: 'sam', password: 'sams-pass-1234', password_confirm: 'sams-pass-1234'});
        await db('sessions').update({created_at: new Date(Date.now() - 20*MINUTE)});

        await this.http_post_json('/auth/sign-out');
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.authenticated, false);
        assert.strictEqual(status.error, null);
        assert.deepStrictEqual(await db('user_identities').where({type: 'email'}), []);
    });

});

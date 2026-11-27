const assert = require('assert');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');

// See an_account_with_no_address_adds_one_at_verify.md.
describe('An account with no address adds one at verify | stories', function () {

    beforeEach(function () {
        config.confirm_email.required = true;
    });

    async function sam_signs_up(ctx) {
        await ctx.http_post_json('/auth/sign-up', {username: 'sam', password: 'sams-pass-1234', password_confirm: 'sams-pass-1234'});
    }

    it('Sam signs up with a username and is held at verify, where the request names adding an address', async function () {
        await sam_signs_up(this);
        const held = await this.client.get_json_no_redirects('/private/page');
        assert.strictEqual(held.status, 302);
        assert.match(held.headers.location, /^\/auth\/email-verify\b/);

        await this.http_post_json('/auth/email-verify/request');

        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.error, 'This account has no email address yet: add one, and a confirmation is sent to it');
        assert.deepStrictEqual(status.providers.map(v => v.type), ['username']);
    });

    it('Sam adds his address there; its link confirms it and the app lets him in', async function () {
        await sam_signs_up(this);

        await this.http_post_json('/auth/email/add', {email: 'sam@authwall.test'});
        await this.wait_for_emails(1);
        const mail = this.sent_emails[0];
        assert.strictEqual(mail.to, 'sam@authwall.test');
        assert.strictEqual(mail.name, const_email.confirm_email);

        const link = new URL(mail.placeholders.link);
        await this.open_link(link.pathname + link.search);
        assert.strictEqual((await this.client.get_json_no_redirects('/private/page')).status, 200);
    });

    it('an account with an address to confirm is mailed its confirmation, as before', async function () {
        await this.http_post_json('/auth/sign-up', {email: 'held@authwall.test', password: 'held-pass-1234', password_confirm: 'held-pass-1234'});
        await this.wait_for_emails(1);
        assert.strictEqual(this.sent_emails.at(-1).to, 'held@authwall.test');
    });

});

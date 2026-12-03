const assert = require('assert');
const config = require('../../../config');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// A code typed after the same mail's link verified the address has nothing
// left to do: it lands where a right code lands, with no error.
describe('Code typed after the link shows the address verified | stories', function () {

    it('lands Nina on the verified page when the link went first', async function () {
        await this.sign_in({email: 'nina@authwall.test', password: 'pass123', verified: false});
        await this.http_post_json('/auth/email-verify/request');
        await this.wait_for_emails(1);
        const {link, code} = this.sent_emails[0].placeholders;
        await this.open_link(urlmod(config.pages.email_verify_confirm, {token: new URL(link).searchParams.get('token')}));

        const {csrf_token} = await this.http_get_json('/auth/status');
        const answer = await this.client.post_json_no_redirects('/auth/email-verify/confirm', {code, _csrf: csrf_token});
        assert.strictEqual(answer.headers.location, config.pages.email_verify_success);

        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.error, null);
        assert.ok(status.providers.find(v => v.type === 'email').verified_at);
    });

    it('still tells an account with no address to add one', async function () {
        await this.sign_in({username: 'sam', password: 'pass123'});
        await this.http_post_json('/auth/email-verify/confirm', {code: '123456'});

        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.error, 'This account has no email address yet: add one, and a confirmation is sent to it');
    });

});

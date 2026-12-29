const als = require('../../../src/helpers/als');
const assert = require('assert');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const {mock} = require('node:test');

// See approval_stays_when_its_link_fails_to_leave.md.
describe('An approval stays when its link fails to leave | stories', function () {

    afterEach(function () {
        mock.restoreAll();
    });

    // The mail service answers 500 to the next mail, and sends the ones after.
    function mail_fail_once() {
        let fail = true;

        const original_send = als.mailer.send;
        mock.method(als.mailer, 'send', async function (params) {
            if (fail) {
                fail = false;
                throw new Error('Request failed with status code 500');
            }
            return original_send(params);
        });
    }

    it('Bea opens the approval again after its link failed: the link goes to her new address, and the change goes through', async function () {
        await this.sign_in({email: 'old@authwall.test', password: 'pass1234'});
        await this.http_post_json('/auth/email-change/request', {email: 'new@authwall.test'});
        await this.wait_for_emails(1);
        const approval = this.sent_emails.find(v => v.name === const_email.email_change_approve);
        const approve_url = urlmod(config.pages.email_change_approve, {token: approval.placeholders.token});
        this.sent_emails.splice(0);

        mail_fail_once();
        await this.open_link(approve_url);
        assert.match((await this.http_get_json('/auth/status')).error, /^An error occurred \[\w+\]$/);
        assert.deepStrictEqual(this.sent_emails, []);

        await this.open_link(approve_url);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
        await this.wait_for_emails(1);
        const link = this.sent_emails.find(v => v.name === const_email.email_change_requested);
        assert.strictEqual(link?.to, 'new@authwall.test');

        await this.open_link(urlmod(config.pages.email_change_confirm, {token: link.placeholders.token}));
        const emails = await db('user_identities').where({type: 'email'}).pluck('value');
        assert.deepStrictEqual(emails, ['new@authwall.test']);
    });

});

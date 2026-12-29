const als = require('../../../src/helpers/als');
const assert = require('assert');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const {mock} = require('node:test');

// See failed_mail_holds_no_wait.md.
describe('Failed mail holds no wait | stories', function () {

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

    async function read_error(ctx) {
        const status = await ctx.http_get_json('/auth/status');
        return status.error ?? null;
    }

    it('sends a magic link asked again at once after its mail failed', async function () {
        config.flows.magic_link.mode = 'link';
        mail_fail_once();
        await this.http_post_json('/auth/magic-link/request', {email: 'mocha@authwall.test'});
        assert.match(await read_error(this), /^An error occurred/);
        await this.http_post_json('/auth/magic-link/request', {email: 'mocha@authwall.test'});
        assert.deepStrictEqual(this.sent_emails.map(v => v.name), [const_email.magic_link_without_code]);
    });

    it('sends a magic link to another address after a failure', async function () {
        config.flows.magic_link.mode = 'link';
        mail_fail_once();
        await this.http_post_json('/auth/magic-link/request', {email: 'mocha@authwall.test'});
        await this.http_post_json('/auth/magic-link/request', {email: 'another@authwall.test'});
        assert.deepStrictEqual(this.sent_emails.map(v => v.to), ['another@authwall.test']);
    });

    it('still holds the minute after a magic link that was sent', async function () {
        config.flows.magic_link.mode = 'link';
        await this.http_post_json('/auth/magic-link/request', {email: 'mocha@authwall.test'});
        await this.http_post_json('/auth/magic-link/request', {email: 'mocha@authwall.test'});
        assert.deepStrictEqual(this.sent_emails.map(v => v.name), [const_email.magic_link_without_code]);
    });

    it('sends a magic link asked again at once with sign-up closed, the browser told nothing', async function () {
        config.flows.magic_link.mode = 'link';
        await this.add_user({email: 'mocha@authwall.test', password: 'pass1234'});
        config.sign_up.enabled = false;
        mail_fail_once();
        await this.http_post_json('/auth/magic-link/request', {email: 'mocha@authwall.test'});
        assert.strictEqual(await read_error(this), null);
        // Asked again once its mail has failed, after the answer: until then
        // its link stands, and holds the minute
        await this.wait_for_log(/\[error_handler\] ⚠️ .*status code 500/);
        await this.http_post_json('/auth/magic-link/request', {email: 'mocha@authwall.test'});
        await this.wait_for_emails(1);
        assert.deepStrictEqual(this.sent_emails.map(v => v.name), [const_email.magic_link_without_code]);
        assert.match(this.written_logs.join('\n'), /\[error_handler\] ⚠️ .*status code 500/);
    });

    it('lets Resend send at once after a sign-up whose welcome failed', async function () {
        config.confirm_email.enabled = true;
        mail_fail_once();
        await this.http_post_json('/auth/sign-up', {email: 'mocha@authwall.test', password: 'pass1234', password_confirm: 'pass1234'});
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.authenticated, true);
        // The welcome fails after the answer
        await this.wait_for_log(/\[error_handler\] ⚠️ .*status code 500/);
        assert.match(this.written_logs.join('\n'), /\[error_handler\] ⚠️ .*status code 500/);
        await this.http_post_json('/auth/email-verify/request');
        assert.strictEqual(await read_error(this), null);
        assert.deepStrictEqual(this.sent_emails.map(v => v.name), [const_email.confirm_email]);
    });

    it('lets Resend send at once after a resend that failed', async function () {
        await this.sign_in({email: 'mocha@authwall.test', password: 'pass1234', verified: false});
        this.sent_emails.splice(0);
        mail_fail_once();
        await this.http_post_json('/auth/email-verify/request');
        assert.match(await read_error(this), /^An error occurred/);
        await this.http_post_json('/auth/email-verify/request');
        assert.strictEqual(await read_error(this), null);
        assert.deepStrictEqual(this.sent_emails.map(v => v.name), [const_email.confirm_email]);
    });

    it('lets Resend send at once after an added address whose link failed', async function () {
        await this.sign_in({username: 'mocha', password: 'pass1234'});
        await this.mark_confirmed({reason: 'email_add', email: 'added@authwall.test'});
        this.sent_emails.splice(0);
        mail_fail_once();
        await this.http_post_json('/auth/email/add', {email: 'added@authwall.test'});
        assert.match(await read_error(this), /^An error occurred/);
        await this.http_post_json('/auth/email-verify/request');
        assert.strictEqual(await read_error(this), null);
        assert.deepStrictEqual(this.sent_emails.map(v => v.to), ['added@authwall.test']);
    });

    it('sends an email change asked again at once after its approval failed', async function () {
        await this.sign_in({email: 'old@authwall.test', password: 'pass1234'});
        this.sent_emails.splice(0);
        mail_fail_once();
        await this.http_post_json('/auth/email-change/request', {email: 'new@authwall.test'});
        assert.match(await read_error(this), /^An error occurred/);
        await this.http_post_json('/auth/email-change/request', {email: 'new@authwall.test'});
        assert.strictEqual(await read_error(this), null);
        assert.deepStrictEqual(this.sent_emails.map(v => v.name), [const_email.email_change_approve]);
    });

    it('sends an email change asked again at once after its link failed, with no primary', async function () {
        await this.sign_in({email: 'old@authwall.test', password: 'pass1234', verified: false});
        await this.mark_confirmed({reason: 'email_change', email: 'new@authwall.test'});
        this.sent_emails.splice(0);
        mail_fail_once();
        await this.http_post_json('/auth/email-change/request', {email: 'new@authwall.test'});
        assert.match(await read_error(this), /^An error occurred/);
        await this.mark_confirmed({reason: 'email_change', email: 'new@authwall.test'});
        await this.http_post_json('/auth/email-change/request', {email: 'new@authwall.test'});
        assert.strictEqual(await read_error(this), null);
        assert.deepStrictEqual(this.sent_emails.map(v => v.name), [const_email.email_change_requested]);
    });

    it('sends a confirmation code asked again at once after its mail failed', async function () {
        await this.sign_in({username: 'mocha', email: 'mocha@authwall.test', password: 'pass1234'});
        this.sent_emails.splice(0);
        mail_fail_once();
        await this.http_post_json('/auth/confirm/request');
        assert.match(await read_error(this), /^An error occurred/);
        await this.http_post_json('/auth/confirm/request');
        assert.strictEqual(await read_error(this), null);
        assert.deepStrictEqual(this.sent_emails.map(v => v.name), [const_email.confirm_code]);
    });

});

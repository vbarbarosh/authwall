const assert = require('assert');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');

// See email_change_asked_again_ends_the_earlier_one.md.
describe('Email change asked again ends the earlier one | stories', function () {

    it('refuses the link mailed to the mistyped address once Nina asks again', async function () {
        await nina_signed_in(this);
        await this.http_post_json('/auth/email-change/request', {email: 'nina@exmaple.test'});
        await this.approve_email_change();
        const typo_link = this.sent_emails.find(v => v.to === 'nina@exmaple.test').placeholders.confirm_link;
        await this.http_post_json('/auth/email-change/request', {email: 'nina@example.test'});

        this.client.cookies.clear();
        await this.open_link(typo_link);
        assert.match((await this.http_get_json('/auth/status')).error, /Invalid or expired/);
        assert.deepStrictEqual(await db('user_identities').where({type: 'email'}).pluck('value_normalized'), ['nina@authwall.test']);
    });

    it('refuses the approval of the mistyped change once Nina asks again', async function () {
        await nina_signed_in(this);
        await this.http_post_json('/auth/email-change/request', {email: 'nina@exmaple.test'});
        const typo_approval = this.sent_emails.findLast(v => v.name === const_email.email_change_approve);
        await this.http_post_json('/auth/email-change/request', {email: 'nina@example.test'});

        await this.open_link(typo_approval.placeholders.approve_link);
        assert.match((await this.http_get_json('/auth/status')).error, /Invalid or expired/);
        assert.strictEqual(this.sent_emails.filter(v => v.to === 'nina@exmaple.test').length, 0);
    });

    it('lets the change Nina asked last go through', async function () {
        await nina_signed_in(this);
        await this.http_post_json('/auth/email-change/request', {email: 'nina@exmaple.test'});
        await this.approve_email_change();
        await this.http_post_json('/auth/email-change/request', {email: 'nina@example.test'});
        await this.approve_email_change();

        await this.open_link(this.sent_emails.find(v => v.to === 'nina@example.test').placeholders.confirm_link);
        assert.deepStrictEqual(await db('user_identities').where({type: 'email'}).pluck('value_normalized'), ['nina@example.test']);
    });

});

// Nina, signed in with her one address, its primary.
async function nina_signed_in(test)
{
    await test.add_user({email: 'nina@authwall.test', password: 'pass-1234-nina'});
    await test.http_post_json('/auth/sign-in', {username: 'nina@authwall.test', password: 'pass-1234-nina'});
}

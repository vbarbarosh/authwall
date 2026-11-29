const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// See handover_by_verification_link_is_recorded_on_the_account.md. A
// verification link opened where the account is not signed in, for an
// account whose only way in is its password, hands the account to the reader
// of the mailbox.
describe('Handover by verification link is recorded on the account | stories', function () {

    it('records the handover against the account handed over', async function () {
        const {user_id} = await this.sign_in({email: 'mocha@authwall.test', password: 'pass123', verified: false});
        const token = await verification_token(this);
        this.client.cookies.clear();
        await this.open_link(urlmod(config.pages.email_verify_confirm, {token}));
        const event = await db('auth_events').where({event_type: 'email_verified'}).first();
        assert.strictEqual(event.user_id, user_id);
        assert.deepStrictEqual(JSON.parse(event.custom), {new_owner: true});
    });

    it('records a verification in the same browser against the account, as before', async function () {
        const {user_id} = await this.sign_in({email: 'mocha@authwall.test', password: 'pass123', verified: false});
        const token = await verification_token(this);
        await this.open_link(urlmod(config.pages.email_verify_confirm, {token}));
        const event = await db('auth_events').where({event_type: 'email_verified'}).first();
        assert.strictEqual(event.user_id, user_id);
    });

});

// The token of the verification link mailed to the signed-in account.
async function verification_token(ctx)
{
    await ctx.http_post_json('/auth/email-verify/request');
    await ctx.wait_for_emails(1);
    const {link} = ctx.sent_emails.find(v => v.placeholders?.link).placeholders;
    return new URL(link).searchParams.get('token');
}

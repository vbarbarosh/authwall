const assert = require('assert');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');

const WAIT = 'Email change already requested, please wait';
const SECOND_MS = 1000;

// See email_change_told_to_wait_asks_nothing_first.md.
describe('An email change told to wait asks nothing first | stories', function () {

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
    });

    it('Bea asks again twenty seconds after her change went out: she is told to wait, and asked nothing', async function () {
        await this.sign_in({email: 'bea@authwall.test', password: 'beas-pass-123', verified: false});
        await this.http_post_json('/auth/email-change/request', {email: 'bea@new.test'});
        await this.confirm({password: 'beas-pass-123'});
        await this.http_post_json('/auth/email-change/request', {email: 'bea@new.test'});
        await this.wait_for_emails(1);
        assert.strictEqual(this.sent_emails[0].to, 'bea@new.test');

        await this.http_post_json('/auth/email-change/request', {email: 'bea@new.test'});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: WAIT, confirmation: null});
    });

    it('Bea asks for the address Carl asked for a moment before: she is told to wait, and confirms once after the minute', async function () {
        await this.sign_in({email: 'carl@authwall.test', password: 'carls-pass-123'});
        await this.http_post_json('/auth/email-change/request', {email: 'bea@new.test'});
        this.client.cookies.clear();
        await this.sign_in({email: 'bea@authwall.test', password: 'beas-pass-123', verified: false});

        await this.http_post_json('/auth/email-change/request', {email: 'bea@new.test'});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: WAIT, confirmation: null});

        await rows_age('email_change_tokens', 61*SECOND_MS);
        await this.http_post_json('/auth/email-change/request', {email: 'bea@new.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Confirm it is you before changing your email');
        await this.confirm({password: 'beas-pass-123'});
        await this.http_post_json('/auth/email-change/request', {email: 'bea@new.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
        await this.wait_for_emails(1);
        assert.strictEqual(this.sent_emails[0].to, 'bea@new.test');
    });

    it('Bea confirms her address while her change waits to be confirmed: the change goes to her address to approve, and nothing waits', async function () {
        await this.sign_in({email: 'bea@authwall.test', password: 'beas-pass-123', verified: false});
        await this.http_post_json('/auth/email-change/request', {email: 'bea@new.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).confirmation.reason, 'email_change');
        const now = new Date();
        await db('user_identities').where({value_normalized: 'bea@authwall.test'}).update({verified_at: now, primary_at: now});

        await this.http_post_json('/auth/email-change/request', {email: 'bea@new.test'});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: null, confirmation: null});
        assert.strictEqual(this.sent_emails.findLast(v => v.name === const_email.email_change_approve).to, 'bea@authwall.test');
    });

    it('Ann types the code of her token after asking to move her address in another tab: the token is created', async function () {
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass-123'});
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        const shown = await this.confirmation_shown();
        await this.wait_for_emails(1);
        const {code} = this.sent_emails.find(v => v.name === const_email.confirm_code).placeholders;

        await this.http_post_json('/auth/email-change/request', {email: 'ann@new.test'});
        await this.http_post_json('/auth/confirm', {...shown, code});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);

        const created = await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        assert.match(created.token, /^awp_/);
    });

});

// Every time the table's rows keep moves back by ms: as if the clock moved
// forward.
async function rows_age(table, ms)
{
    for (const row of await db(table)) {
        const times = {};
        for (const column of ['created_at', 'updated_at', 'approved_at', 'expires_at']) {
            if (row[column]) {
                times[column] = new Date(new Date(row[column]).getTime() - ms);
            }
        }
        await db(table).where({id: row.id}).update(times);
    }
}

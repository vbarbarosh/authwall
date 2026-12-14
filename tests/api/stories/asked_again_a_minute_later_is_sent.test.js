const assert = require('assert');
const db = require('../../../db');

const SECOND_MS = 1000;
const MINUTE_MS = 60*SECOND_MS;

// See asked_again_a_minute_later_is_sent.md.
describe('Asked again a minute later, it is sent | stories', function () {

    it('Ann presses "Resend code" a minute after her confirmation code: a second one is sent', async function () {
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass', verified: true});
        const asked_at = Date.now();
        await this.http_post_json('/auth/confirm/request');
        const code = await db('confirm_codes').first();
        assert_made_at(code.created_at, asked_at);
        assert.strictEqual(new Date(code.expires_at) - new Date(code.created_at), 10*MINUTE_MS);

        await rows_age('confirm_codes', 61*SECOND_MS);
        await this.http_post_json('/auth/confirm/request');

        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
        assert.strictEqual((await db('confirm_codes')).length, 2);
    });

    it('Ann asks for her email change again a minute later: it goes out, and its approval keeps the time it was given', async function () {
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass', verified: true});
        const asked_at = Date.now();
        await this.http_post_json('/auth/email-change/request', {email: 'new@authwall.test'});
        const change = await db('email_change_tokens').first();
        assert_made_at(change.created_at, asked_at);
        assert.strictEqual(new Date(change.expires_at) - new Date(change.created_at), 30*MINUTE_MS);

        await rows_age('email_change_tokens', 61*SECOND_MS);
        await this.http_post_json('/auth/email-change/request', {email: 'new@authwall.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);

        const approved_at = Date.now();
        await this.approve_email_change();
        const approved = await db('email_change_tokens').whereNotNull('approved_at').first();
        assert_made_at(approved.approved_at, approved_at);
        assert.strictEqual(new Date(approved.expires_at) - new Date(approved.approved_at), 30*MINUTE_MS);
    });

});

// A time kept as the moment it was made: within the seconds of the request,
// as a database that keeps whole seconds rounds it.
function assert_made_at(value, ms)
{
    const off = new Date(value).getTime() - ms;
    assert.ok(Math.abs(off) < 2*SECOND_MS, `${new Date(value).toJSON()} is ${off} ms off the request`);
}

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

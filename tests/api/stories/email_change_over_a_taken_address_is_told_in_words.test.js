const assert = require('assert');
const db = require('../../../db');
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');

// See email_change_over_a_taken_address_is_told_in_words.md. Ann asks to
// move her account from old@ to new@ and gets the confirm link at new@; in
// between, Bob's account takes new@, confirmed or not.
describe('Email change over a taken address is told in words | stories', function () {

    it('moves the address when nobody took it', async function () {
        const link = await ann_asks_for_new(this);
        await this.open_link(link);
        assert.deepStrictEqual(await ann_addresses(this), ['new@authwall.test']);
    });

    it('refuses in words over another account\'s confirmed address, and changes nothing', async function () {
        const link = await ann_asks_for_new(this);
        await this.add_user({email: 'new@authwall.test', password: 'pass456', verified: true});
        await this.open_link(link);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'An account already uses this address');
        assert.deepStrictEqual(await ann_addresses(this), ['old@authwall.test']);
    });

    it('moves the address over a pending claim of an account with another way in', async function () {
        const link = await ann_asks_for_new(this);
        const {user_id} = await this.add_user({email: 'new@authwall.test', password: 'pass456', verified: false});
        const now = new Date();
        await db('user_identities').insert({uid: random_uid_user_identity(), user_id, type: 'oauth_github', value: 'bob-gh', value_normalized: 'bob-gh', created_at: now, updated_at: now, verified_at: now});
        await this.open_link(link);
        assert.deepStrictEqual(await ann_addresses(this), ['new@authwall.test']);
    });

    it('asks over a pending claim past its confirmation window, and moves the address on "Change anyway"', async function () {
        const link = await ann_asks_for_new(this);
        const {user_id} = await this.add_user({email: 'new@authwall.test', password: 'pass456', verified: false});
        await db('user_identities').where({user_id}).update({created_at: new Date(Date.now() - 60*60*1000)});
        await this.open_link(link);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'An account already uses this address and never confirmed it. Yours? Sign in to it with its password. Not yours? Change anyway: that one is removed.');
        assert.deepStrictEqual(await ann_addresses(this), ['old@authwall.test']);

        await this.http_post_json('/auth/email-change/confirm/open', {token: new URL(link).searchParams.get('token'), not_mine: '1'});
        assert.deepStrictEqual(await ann_addresses(this), ['new@authwall.test']);
    });

    it('asks to try later over a fresh pending claim of an account with no other way in', async function () {
        const link = await ann_asks_for_new(this);
        await this.add_user({email: 'new@authwall.test', password: 'pass456', verified: false});
        await this.open_link(link);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Another account is still confirming this address: try again later');
        assert.deepStrictEqual(await ann_addresses(this), ['old@authwall.test']);
    });

});

// Ann signed in at old@, her change to new@ asked and approved: the link
// mailed to new@.
async function ann_asks_for_new(ctx)
{
    await ctx.add_user({email: 'old@authwall.test', password: 'pass123'});
    await ctx.http_post_json('/auth/sign-in', {username: 'old@authwall.test', password: 'pass123'});
    await ctx.http_post_json('/auth/email-change/request', {email: 'new@authwall.test'});
    await ctx.approve_email_change();
    return ctx.sent_emails.find(v => v.to === 'new@authwall.test').placeholders.confirm_link;
}

async function ann_addresses(ctx)
{
    const status = await ctx.http_get_json('/auth/status');
    return status.providers.filter(v => v.type === 'email').map(v => v.value_normalized);
}

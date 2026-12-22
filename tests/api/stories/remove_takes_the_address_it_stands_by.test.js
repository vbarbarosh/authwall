const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');

// See remove_takes_the_address_it_stands_by.md.
describe('Remove takes the address it stands by | stories', function () {

    it('removes ann@gmail.test, by its row\'s button, and leaves the primary', async function () {
        await ann_signs_in(this);
        const uid = await uid_of(this, 'ann@gmail.test');
        await this.http_post_json('/auth/email/remove', {uid});
        const {confirmation} = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(confirmation, {reason: 'email_remove', email: 'ann@gmail.test'});

        this.sent_emails.splice(0);
        await this.confirm({password: 'anns-pass'});
        await this.http_post_json('/auth/email/remove', {uid});
        assert.deepStrictEqual(await addresses(this), {error: null, addresses: ['ann@corp.test (primary)']});
        await this.wait_for_emails(1);
        assert.deepStrictEqual(this.sent_emails.map(v => v.to), ['ann@gmail.test']);
    });

    it('does not remove the primary with a confirmation given for the other address', async function () {
        await ann_signs_in(this);
        await this.http_post_json('/auth/email/remove', {uid: await uid_of(this, 'ann@gmail.test')});
        await this.confirm({password: 'anns-pass'});
        await this.http_post_json('/auth/email/remove', {uid: await uid_of(this, 'ann@corp.test')});
        assert.deepStrictEqual(await addresses(this), {error: 'Confirm it is you before removing your email', addresses: ['ann@corp.test (primary)', 'ann@gmail.test']});
    });

    it('removes none in place of an address already removed in another tab', async function () {
        await ann_signs_in(this);
        const uid = await uid_of(this, 'ann@gmail.test');
        await db('user_identities').where({uid}).delete();
        await this.http_post_json('/auth/email/remove', {uid});
        assert.deepStrictEqual(await addresses(this), {error: null, addresses: ['ann@corp.test (primary)']});
    });

    it('removes the second address where a confirmed one is required, and keeps the last', async function () {
        config.confirm_email.required = true;
        await ann_signs_in(this);
        const uid = await uid_of(this, 'ann@gmail.test');
        await this.http_post_json('/auth/email/remove', {uid});
        await this.confirm({password: 'anns-pass'});
        await this.http_post_json('/auth/email/remove', {uid});
        assert.deepStrictEqual(await addresses(this), {error: null, addresses: ['ann@corp.test (primary)']});

        await this.http_post_json('/auth/email/remove', {uid: await uid_of(this, 'ann@corp.test')});
        assert.deepStrictEqual(await addresses(this), {error: 'Cannot remove email: a verified email is required to sign in', addresses: ['ann@corp.test (primary)']});
    });

    it('asks a page that does not name the address to reload, and removes neither', async function () {
        await ann_signs_in(this);
        await this.http_post_json('/auth/email/remove', {});
        assert.deepStrictEqual(await addresses(this), {error: 'Your account has more than one address: reload the page, then remove the one you mean', addresses: ['ann@corp.test (primary)', 'ann@gmail.test']});
    });

});

// Ann, signed in, with her primary address and the one her Google brought.
async function ann_signs_in(ctx)
{
    const {user_id} = await ctx.sign_in({username: 'ann', email: 'ann@corp.test', password: 'anns-pass'});
    const now = new Date();
    await db('user_identities').insert({uid: random_uid_user_identity(), user_id, type: const_user_identity.email, value: 'ann@gmail.test', value_normalized: 'ann@gmail.test', created_at: now, updated_at: now, verified_at: now});
}

// What /auth/status says next: the error it carries and the addresses.
async function addresses(ctx)
{
    const {error, providers} = await ctx.http_get_json('/auth/status');
    const emails = providers.filter(v => v.type === const_user_identity.email);
    return {error, addresses: emails.map(v => v.primary_at ? `${v.value} (primary)` : v.value)};
}

// The uid the profile page has for this address.
async function uid_of(ctx, email)
{
    const {providers} = await ctx.http_get_json('/auth/status');
    return providers.find(v => v.value === email).uid;
}

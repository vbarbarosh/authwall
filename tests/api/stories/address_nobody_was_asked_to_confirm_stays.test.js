const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');

// See address_nobody_was_asked_to_confirm_stays.md.
describe('An address nobody was asked to confirm stays with its account | stories', function () {

    beforeEach(function () {
        config.confirm_email.required = false;
        config.flows.password.min_password_length = 4;
    });

    // Ann signed up with her address and a password and is in at once: here
    // nobody is asked to confirm. The confirmation window has passed since.
    async function ann_signs_up_and_time_passes(ctx) {
        await ctx.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'anns-pass', password_confirm: 'anns-pass'});
        assert.strictEqual((await ctx.http_get_json('/auth/status')).authenticated, true);
        const then = new Date(Date.now() - (config.confirm_email.expires_minutes + 1)*60*1000);
        await db('user_identities').where({value_normalized: 'ann@corp.test'}).update({created_at: then});
        await db('email_verify_tokens').where({email_normalized: 'ann@corp.test'}).update({created_at: then, expires_at: then});
        await db('auth_events').update({created_at: then});
        const {user_id} = await anns_address();
        ctx.client.cookies.clear();
        // The sign-up's mail leaves after its answer: waited for, or it lands
        // after the clear and is read as the next one.
        await ctx.wait_for_emails(1);
        ctx.sent_emails.splice(0);
        return user_id;
    }

    function anns_address() {
        return db('user_identities').where({type: const_user_identity.email, value_normalized: 'ann@corp.test'}).first();
    }

    // Ann signs in with her address and her password, as she did before.
    async function ann_signs_in(ctx) {
        ctx.client.cookies.clear();
        await ctx.http_post_json('/auth/sign-in', {username: 'ann@corp.test', password: 'anns-pass'});
        return ctx.http_get_json('/auth/status');
    }

    it('Mallory signs up with Ann\'s address sixteen minutes later: "Email already exists", and Ann signs in as before', async function () {
        const ann_id = await ann_signs_up_and_time_passes(this);

        await this.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'mallorys-pass', password_confirm: 'mallorys-pass'});
        const status = await this.http_get_json('/auth/status');
        assert.deepStrictEqual([status.error, status.authenticated], ['Email already exists', false]);
        assert.strictEqual((await anns_address())?.user_id, ann_id);
        assert.strictEqual((await ann_signs_in(this)).authenticated, true);
    });

    it('Bea, signed in, adds Ann\'s address: "Email already registered", and it stays Ann\'s', async function () {
        const ann_id = await ann_signs_up_and_time_passes(this);
        await this.sign_in({username: 'bea', password: 'beas-pass'});

        await this.http_post_json('/auth/email/add', {email: 'ann@corp.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Email already registered');
        assert.strictEqual((await anns_address())?.user_id, ann_id);
        assert.strictEqual((await ann_signs_in(this)).authenticated, true);
    });

    it('Bea asks to change her address to Ann\'s: "Email already registered", and no link is mailed to it', async function () {
        const ann_id = await ann_signs_up_and_time_passes(this);
        await this.sign_in({username: 'bea', email: 'bea@corp.test', password: 'beas-pass'});

        await this.http_post_json(config.pages.email_change_request, {email: 'ann@corp.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Email already registered');
        assert.deepStrictEqual(this.sent_emails.filter(v => v.to === 'ann@corp.test'), []);
        assert.strictEqual((await anns_address())?.user_id, ann_id);
    });

    it('who proves the mailbox still gets the address: Vera\'s magic link, and her "Start a new account", move hers off the account of Sid, who typed it', async function () {
        const sid_id = await ann_signs_up_and_time_passes(this);

        await this.http_post_json('/auth/magic-link/request', {email: 'ann@corp.test'});
        await this.http_post_json('/auth/magic-link/confirm', {email: 'ann@corp.test', code: this.sent_emails[0].placeholders.code, not_mine: '1'});
        const status = await this.http_get_json('/auth/status');
        assert.deepStrictEqual([status.error, status.authenticated], [null, true]);
        const moved = await anns_address();
        assert.notStrictEqual(moved.user_id, sid_id);
        assert.ok(moved.verified_at);
    });

    it('where confirming is required, an address nobody confirmed within the window still goes to the next sign-up', async function () {
        config.confirm_email.required = true;
        await this.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'anns-pass', password_confirm: 'anns-pass'});
        const then = new Date(Date.now() - (config.confirm_email.expires_minutes + 1)*60*1000);
        await db('user_identities').where({value_normalized: 'ann@corp.test'}).update({created_at: then});
        await db('email_verify_tokens').where({email_normalized: 'ann@corp.test'}).update({created_at: then, expires_at: then});
        await db('auth_events').update({created_at: then});
        const {user_id: ann_id} = await anns_address();
        this.client.cookies.clear();

        await this.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'mallorys-pass', password_confirm: 'mallorys-pass'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
        assert.notStrictEqual((await anns_address()).user_id, ann_id);
    });

});

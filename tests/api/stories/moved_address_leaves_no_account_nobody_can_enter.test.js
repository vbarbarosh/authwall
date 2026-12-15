const assert = require('assert');
const config = require('../../../config');
const const_auth_event = require('../../../src/helpers/const/const_auth_event');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const fs = require('fs');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');

// See moved_address_leaves_no_account_nobody_can_enter.md.
describe('A moved address leaves no account nobody can enter | stories', function () {

    // Confirming is required here, as it is by default: an address nobody
    // confirmed within the window goes to the next sign-up.
    beforeEach(function () {
        config.confirm_email.required = true;
        config.flows.password.min_password_length = 4;
    });

    // Signs up and lets the confirmation window pass with the address not
    // confirmed. The browser stays signed in.
    async function sign_up_and_wait(ctx, fields) {
        await ctx.http_post_json('/auth/sign-up', {...fields, password_confirm: fields.password});
        const then = new Date(Date.now() - (config.confirm_email.expires_minutes + 1)*60*1000);
        await db('user_identities').where({value_normalized: fields.email}).update({created_at: then});
        await db('email_verify_tokens').where({email_normalized: fields.email}).update({created_at: then, expires_at: then});
        await db('auth_events').update({created_at: then});
        // The sign-up's mail leaves after its answer: waited for, or it lands
        // after the clear and is read as the next one.
        await ctx.wait_for_emails(1);
        ctx.sent_emails.splice(0);
        return db('users').orderBy('id', 'desc').first();
    }

    function account_removed_events() {
        return db('auth_events').where({event_type: const_auth_event.account_removed});
    }

    it('Ann never confirmed; Mallory signs up with her address after the window: Ann\'s account goes with the address, its session too, and the auth log says which and why', async function () {
        const ann = await sign_up_and_wait(this, {email: 'ann@corp.test', password: 'anns-pass'});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
        const anns_browser = this.client.cookies;
        this.client.cookies = new Map();

        await this.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'mallorys-pass', password_confirm: 'mallorys-pass'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);

        const users = await db('users');
        assert.strictEqual(users.length, 1);
        assert.notStrictEqual(users[0].id, ann.id);
        assert.strictEqual((await db('user_identities').where({type: const_user_identity.email}).first()).user_id, users[0].id);
        const events = await account_removed_events();
        assert.strictEqual(events.length, 1);
        assert.partialDeepStrictEqual(JSON.parse(events[0].custom), {user_uid: ann.uid, reason: 'no_identity_left'});
        this.client.cookies = anns_browser;
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);
    });

    it('Gil has a username too: his account stays when his address moves, and he signs in with the username', async function () {
        const gil = await sign_up_and_wait(this, {username: 'gil', email: 'gil@corp.test', password: 'gils-pass'});
        this.client.cookies.clear();

        await this.http_post_json('/auth/sign-up', {email: 'gil@corp.test', password: 'mallorys-pass', password_confirm: 'mallorys-pass'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);

        assert.strictEqual((await db('users')).length, 2);
        assert.deepStrictEqual(await account_removed_events(), []);
        this.client.cookies.clear();
        await this.http_post_json('/auth/sign-in', {username: 'gil', password: 'gils-pass'});
        const status = await this.http_get_json('/auth/status');
        assert.deepStrictEqual([status.authenticated, (await db('sessions').where({user_id: gil.id})).length > 0], [true, true]);
    });

    it('where nobody is asked to confirm, the account of Sid, who typed Vera\'s address, goes when Vera\'s magic link takes the address on her "Start a new account", his picture with it', async function () {
        config.confirm_email.required = false;
        const sid = await sign_up_and_wait(this, {email: 'vera@corp.test', password: 'sids-pass'});
        const sids_folder = fs_path_resolve(config.uploads_dir, sid.slug);
        fs.mkdirSync(sids_folder, {recursive: true});
        fs.writeFileSync(fs_path_resolve(sids_folder, 'avatar.webp'), 'a picture');
        this.client.cookies.clear();

        await this.http_post_json('/auth/magic-link/request', {email: 'vera@corp.test'});
        await this.http_post_json('/auth/magic-link/confirm', {email: 'vera@corp.test', code: this.sent_emails[0].placeholders.code, not_mine: '1'});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);

        const users = await db('users');
        assert.strictEqual(users.length, 1);
        assert.notStrictEqual(users[0].id, sid.id);
        assert.partialDeepStrictEqual(JSON.parse((await account_removed_events())[0].custom), {user_uid: sid.uid, reason: 'no_identity_left'});
        assert.strictEqual(fs.existsSync(sids_folder), false);
    });

});

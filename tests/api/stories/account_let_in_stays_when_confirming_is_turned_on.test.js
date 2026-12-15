const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const fs = require('fs/promises');
const knex = require('knex');
const knexfile = require('../../../knexfile');
const os = require('os');
const path = require('path');

const ASK = 'An account already uses this address and never confirmed it. Yours? Sign in with its password and confirm the address. Not yours? Start a new account: that one is removed.';
const DAY = 24*60*60*1000;
const MIGRATION = '20261213040000_users__entered_at.js';

// See account_let_in_stays_when_confirming_is_turned_on.md.
describe('An account let in stays when confirming is turned on | stories', function () {

    beforeEach(function () {
        config.confirm_email.required = false;
        config.flows.password.min_password_length = 4;
    });

    // Ann signs up while nobody is asked to confirm, and is in at once.
    // Weeks pass, and a confirmed email becomes required.
    async function ann_signs_up_and_confirming_is_turned_on(ctx) {
        await ctx.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'anns-pass', password_confirm: 'anns-pass'});
        assert.strictEqual((await ctx.http_get_json('/auth/status')).authenticated, true);
        await weeks_pass(ctx);
        config.confirm_email.required = true;
        return (await anns_address()).user_id;
    }

    async function weeks_pass(ctx) {
        const then = new Date(Date.now() - 30*DAY);
        await db('user_identities').where({value_normalized: 'ann@corp.test'}).update({created_at: then});
        await db('email_verify_tokens').where({email_normalized: 'ann@corp.test'}).update({created_at: then, expires_at: then});
        await db('auth_events').update({created_at: then});
        ctx.client.cookies.clear();
        // The sign-up's mail leaves after its answer: waited for, or it lands
        // after the clear and is read as the next one.
        await ctx.wait_for_emails(1);
        ctx.sent_emails.splice(0);
    }

    function anns_address() {
        return db('user_identities').where({type: const_user_identity.email, value_normalized: 'ann@corp.test'}).first();
    }

    it('Mallory signs up with Ann\'s address: "Email already exists", and Ann confirms the address at her next sign-in', async function () {
        const ann_id = await ann_signs_up_and_confirming_is_turned_on(this);

        await this.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'mallorys-pass', password_confirm: 'mallorys-pass'});
        const refused = await this.http_get_json('/auth/status');
        assert.deepStrictEqual([refused.error, refused.authenticated], ['Email already exists', false]);
        assert.strictEqual((await anns_address())?.user_id, ann_id);

        this.client.cookies.clear();
        await this.http_post_json('/auth/sign-in', {username: 'ann@corp.test', password: 'anns-pass'});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: 'Email verification required'});
        const before = this.sent_emails.length;
        await this.http_post_json('/auth/email-verify/request', {});
        await this.wait_for_emails(before + 1);
        await this.open_link(this.sent_emails.at(-1).placeholders.link);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});
        assert.deepStrictEqual([(await anns_address()).user_id, Boolean((await anns_address()).verified_at)], [ann_id, true]);
    });

    it('Mallory signs up after Ann signed in and is held at the confirmation: "Email already exists" still', async function () {
        const ann_id = await ann_signs_up_and_confirming_is_turned_on(this);
        await this.http_post_json('/auth/sign-in', {username: 'ann@corp.test', password: 'anns-pass'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Email verification required');
        this.client.cookies.clear();

        await this.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'mallorys-pass', password_confirm: 'mallorys-pass'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Email already exists');
        assert.strictEqual((await anns_address())?.user_id, ann_id);
    });

    it('Bea, signed in with a username, adds Ann\'s address: "Email already registered", and it stays Ann\'s', async function () {
        const ann_id = await ann_signs_up_and_confirming_is_turned_on(this);
        await this.sign_in({username: 'bea', password: 'beas-pass'});
        await this.mark_confirmed({reason: 'email_add', email: 'ann@corp.test'});

        await this.http_post_json('/auth/email/add', {email: 'ann@corp.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Email already registered');
        assert.strictEqual((await anns_address())?.user_id, ann_id);
    });

    it('Bea asks to change her address to Ann\'s: "Email already registered", and no link is mailed to it', async function () {
        const ann_id = await ann_signs_up_and_confirming_is_turned_on(this);
        await this.sign_in({username: 'bea', email: 'bea@corp.test', password: 'beas-pass'});

        await this.http_post_json(config.pages.email_change_request, {email: 'ann@corp.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Email already registered');
        assert.deepStrictEqual(this.sent_emails.filter(v => v.to === 'ann@corp.test'), []);
        assert.strictEqual((await anns_address())?.user_id, ann_id);
    });

    it('who reads the mailbox is asked first, as anywhere: a magic link\'s code removes nothing by itself', async function () {
        const ann_id = await ann_signs_up_and_confirming_is_turned_on(this);

        await this.http_post_json('/auth/magic-link/request', {email: 'ann@corp.test'});
        await this.http_post_json('/auth/magic-link/confirm', {email: 'ann@corp.test', code: this.sent_emails[0].placeholders.code});
        const status = await this.http_get_json('/auth/status');
        assert.deepStrictEqual([status.error, status.authenticated], [ASK, false]);
        assert.strictEqual((await anns_address())?.user_id, ann_id);
    });

    it('a sign-up nobody finished, held at the confirmation from its first minute, still goes to the next sign-up', async function () {
        config.confirm_email.required = true;
        await this.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'sids-pass', password_confirm: 'sids-pass'});
        const held = await this.client.get_json_no_redirects('/private');
        assert.deepStrictEqual([held.status, held.headers.location], [302, `${config.pages.email_verify_request}?return=%2Fprivate`]);
        const sid_id = (await anns_address()).user_id;
        await weeks_pass(this);

        await this.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'anns-pass', password_confirm: 'anns-pass'});
        assert.notStrictEqual((await anns_address()).user_id, sid_id);
        assert.strictEqual(await db('users').where({id: sid_id}).first(), undefined);
    });

    it('the upgrade marks the accounts whose session reaches the app, and no other', async function () {
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-entered-'));
        await using _ = {[Symbol.asyncDispose]: () => fs.rm(dir, {recursive: true, force: true})};
        const old = knex({...knexfile.sqlite, connection: {filename: path.join(dir, 'db.sqlite3')}});
        await using __ = {[Symbol.asyncDispose]: () => old.destroy()};
        await old.migrate.latest();
        await old.migrate.down({name: MIGRATION});
        const now = new Date();
        // Ann is in the app; Bea is held at the confirmation; Cid signed out.
        const [ann_id] = await old('users').insert({uid: 'ann', slug: 'ann', created_at: now, updated_at: now});
        const [bea_id] = await old('users').insert({uid: 'bea', slug: 'bea', created_at: now, updated_at: now});
        await old('users').insert({uid: 'cid', slug: 'cid', created_at: now, updated_at: now});
        const row = {ip: '127.0.0.1', ua: 'n/a', created_at: now, updated_at: now, expires_at: now, last_seen_at: now};
        await old('sessions').insert([
            {...row, uid: 's1', user_id: ann_id, user_uid: 'ann', custom: '{"csrf_token":"a","browser_key":"b"}'},
            {...row, uid: 's2', user_id: bea_id, user_uid: 'bea', custom: '{"csrf_token":"a","browser_key":"b","email":"bea@corp.test","email_verified_at":null}'},
            {...row, uid: 's3', user_id: null, user_uid: null, custom: '{"csrf_token":"a"}'},
        ]);

        await old.migrate.up({name: MIGRATION});
        const marked = await old('users').orderBy('uid').select('uid', 'entered_at');
        assert.deepStrictEqual(marked.map(v => [v.uid, Boolean(v.entered_at)]), [['ann', true], ['bea', false], ['cid', false]]);

        await old.migrate.down({name: MIGRATION});
        assert.strictEqual(await old.schema.hasColumn('users', 'entered_at'), false);
        assert.deepStrictEqual(await old('users').orderBy('uid').pluck('uid'), ['ann', 'bea', 'cid']);
    });

});

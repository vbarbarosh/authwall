const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const create_email_verify_token = require('../../../src/helpers/create_email_verify_token');
const db = require('../../../db');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const MINUTE = 60*1000;

const RIGHT = 'dana@example.test';
const WRONG = 'dana@exmaple.test';

// See mistyped_address_is_put_right_at_verify.md. The page's part is
// tests/playwright/mistyped-address-is-put-right.spec.js; two corrections
// at once are in address_taken_at_the_same_moment_is_told_in_words.test.js.
describe('Mistyped address is put right at verify | stories', function () {

    beforeEach(function () {
        config.confirm_email.required = true;
    });

    // Dana signed up by email alone and mistyped it: the letter with its
    // link went to a stranger. Returns that link, as the letter gives it.
    async function dana_signs_up(ctx, fields = {}) {
        await ctx.http_post_json('/auth/sign-up', {email: WRONG, password: 'danas-pass-1234', password_confirm: 'danas-pass-1234', ...fields});
        await ctx.wait_for_emails(1);
        const {link, code} = ctx.sent_emails[0].placeholders;
        ctx.sent_emails.splice(0);
        return {link: link_path(link), code};
    }

    function link_path(link) {
        const {pathname, search} = new URL(link);
        return pathname + search;
    }

    function account_emails() {
        return db('user_identities').where({type: const_user_identity.email}).orderBy('id').pluck('value');
    }

    async function assert_nothing_changed(ctx, error) {
        const status = await ctx.http_get_json('/auth/status');
        assert.strictEqual(status.error, error);
        assert.strictEqual(status.held_email, WRONG);
        assert.deepStrictEqual(ctx.sent_emails, []);
        const open = await db('email_verify_tokens').where({email_normalized: WRONG}).whereNull('used_at');
        assert.strictEqual(open.length, 1);
    }

    it('Dana reads the typo, sends the right address, and its link lets her into the app', async function () {
        await dana_signs_up(this);
        assert.strictEqual((await this.http_get_json('/auth/status')).held_email, WRONG);

        const {csrf_token} = await this.http_get_json('/auth/status');
        const answer = await this.client.post_json_no_redirects(urlmod('/auth/email/add', {return: '/private/page'}), {email: RIGHT, _csrf: csrf_token});
        assert.strictEqual(answer.headers.location, urlmod(config.pages.email_verify_notice, {return: '/private/page'}));
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.error, null);
        assert.strictEqual(status.held_email, RIGHT);
        assert.deepStrictEqual(await account_emails(), [RIGHT]);

        assert.deepStrictEqual(this.sent_emails.map(v => v.to), [RIGHT]);
        await this.open_link(link_path(this.sent_emails[0].placeholders.link));
        assert.strictEqual((await this.client.get_json_no_redirects('/private/page')).status, 200);
        assert.strictEqual((await this.http_get_json('/auth/status')).held_email, undefined);

        await this.http_post_json('/auth/sign-out');
        await this.http_post_json('/auth/sign-in', {username: RIGHT, password: 'danas-pass-1234'});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

    it('an account with a username too has its address put right in the same step', async function () {
        await dana_signs_up(this, {username: 'dana'});
        await this.http_post_json('/auth/email/add', {email: RIGHT});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
        assert.deepStrictEqual(await account_emails(), [RIGHT]);
    });

    it('the letter at the wrong address no longer does anything, nor does its code or a password reset', async function () {
        const {link, code} = await dana_signs_up(this);
        await this.http_post_json('/auth/magic-link/request', {email: WRONG});
        await this.wait_for_emails(1);
        const sign_in_link = link_path(this.sent_emails[0].placeholders.link);
        this.sent_emails.splice(0);
        await this.http_post_json('/auth/email/add', {email: RIGHT});
        await this.wait_for_emails(1);
        const dana = new Map(this.client.cookies);

        await this.http_post_json('/auth/email-verify/confirm', {code});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Invalid or expired verification code');

        // The stranger's browser: no session of Dana's there.
        this.client.cookies = new Map();
        const {pathname, search} = new URL(link, config.public_url);
        assert.partialDeepStrictEqual(await this.http_get_json(`${pathname}/open${search}`), {error: 'Invalid or expired verification link'});
        await this.open_link(link);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Invalid or expired verification link'});
        await this.open_link(sign_in_link);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Invalid or expired magic link'});
        await this.http_post_json('/auth/password-reset/request', {email: WRONG});
        assert.deepStrictEqual(await db('password_reset_tokens'), []);
        assert.deepStrictEqual(this.sent_emails.map(v => v.to), [RIGHT]);

        this.client.cookies = dana;
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, held_email: RIGHT});
        assert.ok((await db('users').first()).password_hash);
    });

    it('a letter on its way to the wrong address as it is replaced hands the account to nobody', async function () {
        await dana_signs_up(this);
        await this.http_post_json('/auth/email/add', {email: RIGHT});
        const user = await db('users').first();
        const {token} = await create_email_verify_token(user.id, WRONG);
        const dana = new Map(this.client.cookies);

        this.client.cookies = new Map();
        await this.open_link(urlmod(config.pages.email_verify_confirm, {token}));
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Invalid or expired verification link');

        this.client.cookies = dana;
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
        assert.strictEqual((await db('users').first()).password_hash, user.password_hash);
    });

    it('an address another account confirmed is refused, and the old one stays', async function () {
        await this.add_user({email: RIGHT, password: 'anns-pass-1234'});
        await dana_signs_up(this);
        await this.http_post_json('/auth/email/add', {email: RIGHT});
        await assert_nothing_changed(this, 'Email already registered');
        assert.deepStrictEqual(await account_emails(), [RIGHT, WRONG]);
    });

    it('an address the access rules refuse is refused, and the old one stays', async function () {
        config.access.denied_domains = ['evil.test'];
        await dana_signs_up(this);
        await this.http_post_json('/auth/email/add', {email: 'dana@evil.test'});
        await assert_nothing_changed(this, 'Email domain is not allowed');
    });

    it('an address mailed less than a minute ago waits, and the old one stays', async function () {
        await dana_signs_up(this);
        const {user_id} = await this.add_user({username: 'ann', password: 'anns-pass-1234'});
        await create_email_verify_token(user_id, RIGHT);
        await this.http_post_json('/auth/email/add', {email: RIGHT});
        await assert_nothing_changed(this, 'Verification email already sent, please wait');
    });

    it('a sign-in of ten minutes ago or more signs in again first, and the old one stays', async function () {
        await dana_signs_up(this);
        await db('sessions').update({created_at: new Date(Date.now() - 20*MINUTE)});
        await this.http_post_json('/auth/email/add', {email: RIGHT});
        await assert_nothing_changed(this, 'Sign in again before adding an email');
    });

    it('the same address sent again waits its minute, then gets another letter, however old the sign-in', async function () {
        await dana_signs_up(this);
        await this.http_post_json('/auth/email/add', {email: WRONG});
        await assert_nothing_changed(this, 'Verification email already sent, please wait');

        await db('sessions').update({created_at: new Date(Date.now() - 20*MINUTE)});
        await db('email_verify_tokens').update({created_at: new Date(Date.now() - 2*MINUTE)});
        await this.http_post_json('/auth/email/add', {email: 'Dana@exmaple.test'});
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.error, null);
        assert.strictEqual(status.held_email, 'Dana@exmaple.test');
        assert.deepStrictEqual(this.sent_emails.map(v => v.to), ['Dana@exmaple.test']);
        assert.deepStrictEqual(await account_emails(), ['Dana@exmaple.test']);
    });

    it('an account that is not held keeps its answer, and so does one with a confirmed address', async function () {
        config.confirm_email.required = false;
        await dana_signs_up(this);
        await this.http_post_json('/auth/email/add', {email: RIGHT});
        const free = await this.http_get_json('/auth/status');
        assert.strictEqual(free.error, 'Email already connected');
        assert.strictEqual(free.held_email, undefined);

        config.confirm_email.required = true;
        await db('user_identities').update({verified_at: new Date()});
        await this.http_post_json('/auth/email/add', {email: RIGHT});
        const confirmed = await this.http_get_json('/auth/status');
        assert.strictEqual(confirmed.error, 'Email already connected');
        assert.strictEqual(confirmed.held_email, undefined);
        assert.deepStrictEqual(await account_emails(), [WRONG]);
    });

    it('the audit log gets the address that went and the one that came', async function () {
        await dana_signs_up(this);
        await db('auth_events').del();
        await this.http_post_json('/auth/email/add', {email: RIGHT});
        const events = await db('auth_events').orderBy('id');
        const user = await db('users').first();
        assert.partialDeepStrictEqual(events, [
            {event_type: 'identity_removed', event_status: 'success', user_id: user.id, identity_value: WRONG, custom: '{"reason":"pending_email_replaced"}'},
            {event_type: 'identity_added', event_status: 'success', user_id: user.id, identity_value: RIGHT},
            {event_type: 'email_verification_requested', event_status: 'success', user_id: user.id, identity_value: RIGHT},
        ]);
    });

});

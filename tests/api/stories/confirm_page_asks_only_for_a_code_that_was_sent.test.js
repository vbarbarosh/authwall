const als = require('../../../src/helpers/als');
const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const db = require('../../../db');
const {mock} = require('node:test');

const NONE = {expires_in_seconds: 0, resend_in_seconds: 0};

// See confirm_page_asks_only_for_a_code_that_was_sent.md. What the page
// draws of it is
// tests/playwright/confirm-page-asks-only-for-a-code-that-was-sent.spec.js.
describe('The confirm page asks only for a code that was sent | stories', function () {

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
    });

    afterEach(function () {
        mock.restoreAll();
    });

    async function ann_sign_in(ctx) {
        await ctx.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass-123'});
    }

    // Ann asks to remove her address: the page asks whether it is her, and a
    // code is mailed.
    async function removal_ask(ctx) {
        await ctx.http_post_json('/auth/email/remove');
    }

    // Another action that needs the owner.
    async function token_ask(ctx) {
        await ctx.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
    }

    // What the page is told of a code, to the nearest ten seconds: the test
    // takes a few, and MySQL keeps a time to the second, rounded. None left is
    // told as 0, never as a few.
    async function confirm_code_read(ctx) {
        const {confirm_code} = await ctx.http_get_json('/auth/status');
        if (confirm_code) {
            assert.ok(confirm_code.resend_in_seconds <= 60, `never more than the minute: ${confirm_code.resend_in_seconds}`);
            assert.ok(confirm_code.expires_in_seconds <= 10*60, `never more than its ten minutes: ${confirm_code.expires_in_seconds}`);
        }
        return confirm_code && {
            expires_in_seconds: seconds_round(confirm_code.expires_in_seconds),
            resend_in_seconds: seconds_round(confirm_code.resend_in_seconds),
        };
    }

    function seconds_round(value) {
        return value && Math.max(10, 10*Math.round(value/10));
    }

    async function code_age(ms) {
        const {id, created_at, expires_at} = await db('confirm_codes').orderBy('id', 'desc').first();
        await db('confirm_codes').where({id}).update({created_at: new Date(new Date(created_at).getTime() - ms), expires_at: new Date(new Date(expires_at).getTime() - ms)});
    }

    it('opened by its address: none was sent, and one can be sent now', async function () {
        await ann_sign_in(this);
        assert.deepStrictEqual(await confirm_code_read(this), NONE);
    });

    it('an action that asks: its code works for ten minutes, another one is sent after a minute', async function () {
        await ann_sign_in(this);
        await removal_ask(this);
        assert.deepStrictEqual(await confirm_code_read(this), {expires_in_seconds: 600, resend_in_seconds: 60});
        await code_age(40*1000);
        assert.deepStrictEqual(await confirm_code_read(this), {expires_in_seconds: 560, resend_in_seconds: 20});
        await code_age(9*60*1000);
        assert.deepStrictEqual(await confirm_code_read(this), {expires_in_seconds: 20, resend_in_seconds: 0});
        await code_age(21*1000);
        assert.deepStrictEqual(await confirm_code_read(this), NONE);
    });

    it('a mail that failed to leave: none was sent', async function () {
        await ann_sign_in(this);
        mock.method(als.mailer, 'send', async function () {
            throw new Error('Request failed with status code 500');
        });
        await removal_ask(this);
        assert.deepStrictEqual(await confirm_code_read(this), NONE);
    });

    it('a code for the action before: not for this one, which waits out the minute', async function () {
        await ann_sign_in(this);
        await removal_ask(this);
        await token_ask(this);
        assert.deepStrictEqual(await confirm_code_read(this), {expires_in_seconds: 0, resend_in_seconds: 60});
        await removal_ask(this);
        assert.deepStrictEqual(await confirm_code_read(this), {expires_in_seconds: 600, resend_in_seconds: 60});
    });

    it('a code her other browser asked for: typed there alone', async function () {
        await ann_sign_in(this);
        await removal_ask(this);
        this.client.cookies = new Map();
        await this.http_post_json('/auth/sign-in', {username: 'ann', password: 'anns-pass-123'});
        await removal_ask(this);
        assert.deepStrictEqual(await confirm_code_read(this), {expires_in_seconds: 0, resend_in_seconds: 60});
    });

    it('a code typed, and one used up by five wrong tries: gone', async function () {
        await ann_sign_in(this);
        await removal_ask(this);
        await this.confirm();
        assert.strictEqual((await confirm_code_read(this)).expires_in_seconds, 0);

        await code_age(61*1000);
        await token_ask(this);
        for (let tries = 4; tries >= 0; tries--) {
            await this.http_post_json('/auth/confirm', {...await this.confirmation_shown(), code: 'wrong'});
            assert.strictEqual((await confirm_code_read(this)).expires_in_seconds, tries ? 600 : 0);
        }
    });

    it('a code mailed before the upgrade confirms what waits', async function () {
        await ann_sign_in(this);
        await removal_ask(this);
        await this.client.add_to_session({confirm_code_words: undefined});
        assert.strictEqual((await confirm_code_read(this)).expires_in_seconds, 600);
    });

    it('nothing is told where no code can be mailed: no confirmed address, no mailer', async function () {
        await this.sign_in({username: 'bob', password: 'bobs-pass-123'});
        assert.strictEqual(await confirm_code_read(this), null);
        this.client.cookies = new Map();
        await ann_sign_in(this);
        config.mailer.enabled = false;
        assert.strictEqual(await confirm_code_read(this), null);
    });

    it('a personal access token is told nothing of it', async function () {
        await ann_sign_in(this);
        await token_ask(this);
        await this.confirm();
        const {token} = await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        const {data: status} = await axios.get('/auth/status', {baseURL: config.public_url, headers: {Authorization: `Bearer ${token}`}});
        assert.strictEqual(status.authenticated, true);
        assert.strictEqual(status.confirm_code, null);
    });

});

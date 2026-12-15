const als = require('../../../src/helpers/als');
const assert = require('assert');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const {mock} = require('node:test');

const MINUTE_MS = 60*1000;

// See reset_asked_over_and_over_mails_once_a_minute.md.
describe('A reset asked over and over mails once a minute | stories', function () {

    afterEach(function () {
        mock.restoreAll();
    });

    // A reset asked for this address in a browser of its own; where the
    // answer sends the browser, and what the page then says.
    async function reset_ask(ctx, email) {
        ctx.client.cookies = new Map();
        const {csrf_token} = await ctx.http_get_json('/auth/status');
        const res = await ctx.client.post_json_no_redirects('/auth/password-reset/request', {email, _csrf: csrf_token});
        const {error} = await ctx.http_get_json('/auth/status');
        return {location: res.headers.location, error: error ?? null};
    }

    function reset_mails(ctx) {
        return ctx.sent_emails.filter(v => v.name === const_email.password_reset);
    }

    // Moves every reset mailed so far back in time.
    async function resets_age(ms) {
        await db('auth_events').update({created_at: new Date(Date.now() - ms)});
        await db('password_reset_tokens').update({created_at: new Date(Date.now() - ms)});
    }

    it('Mallory asks six times in a minute: Ann gets one mail and one live link, and every ask reads the same', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'pass1234', verified: true});
        const answers = [];
        for (let i = 0; i < 6; i++) {
            answers.push(await reset_ask(this, 'ann@authwall.test'));
        }

        await this.wait_for_emails(1);
        assert.strictEqual(reset_mails(this).length, 1);
        assert.strictEqual((await db('password_reset_tokens').whereNull('used_at')).length, 1);
        assert.deepStrictEqual(answers, Array(6).fill({location: config.pages.password_reset_notice, error: null}));
        assert.deepStrictEqual(await reset_ask(this, 'nobody@authwall.test'), answers[0]);
    });

    it('Ann asks a moment after Mallory: no second mail, and the link of the first sets her password', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'pass1234', verified: true});
        await reset_ask(this, 'ann@authwall.test');
        await reset_ask(this, 'ANN@authwall.test');
        await this.wait_for_emails(1);
        assert.strictEqual(reset_mails(this).length, 1);

        this.client.cookies = new Map();
        const {token} = reset_mails(this)[0].placeholders;
        await this.http_post_json('/auth/password-reset/confirm', {token, password: 'anns-new-pass', password_confirm: 'anns-new-pass'});
        await this.assert_password({email: 'ann@authwall.test', password: 'anns-new-pass'});
    });

    it('a minute after the mail, a new one goes out, and the first link still works', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'pass1234', verified: true});
        await reset_ask(this, 'ann@authwall.test');
        await this.wait_for_emails(1);
        await resets_age(MINUTE_MS + 1000);
        await reset_ask(this, 'ann@authwall.test');
        await this.wait_for_emails(2);
        assert.strictEqual(reset_mails(this).length, 2);
        assert.strictEqual((await db('password_reset_tokens').whereNull('used_at')).length, 2);
    });

    it('a mail that failed holds no wait: asked again at once, it is sent', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'pass1234', verified: true});
        mock.method(als.mailer, 'send', async function () {
            mock.restoreAll();
            throw new Error('Request failed with status code 500');
        });
        // The answer is out before the mail: the failure is the operator's
        // to read, and the page says what it says for any address.
        assert.deepStrictEqual(await reset_ask(this, 'ann@authwall.test'), {location: config.pages.password_reset_notice, error: null});
        await this.wait_for_log(/\[error_handler\] ⚠️ .*status code 500/);

        await reset_ask(this, 'ann@authwall.test');
        await this.wait_for_emails(1);
        assert.strictEqual(reset_mails(this).length, 1);
    });

    it('a minute held for Ann holds no other address', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'pass1234', verified: true});
        await this.add_user({email: 'bob@authwall.test', password: 'pass1234', verified: true});
        await reset_ask(this, 'ann@authwall.test');
        await reset_ask(this, 'bob@authwall.test');
        await this.wait_for_emails(2);
        assert.deepStrictEqual(reset_mails(this).map(v => v.to), ['ann@authwall.test', 'bob@authwall.test']);
    });

});

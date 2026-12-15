const als = require('../../../src/helpers/als');
const assert = require('assert');
const config = require('../../../config');
const const_auth_event = require('../../../src/helpers/const/const_auth_event');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const {mock} = require('node:test');

const MAIL_MS = 300;

// See reset_is_answered_alike_at_once.md.
describe('A password reset is answered alike, at once | stories', function () {

    afterEach(function () {
        mock.restoreAll();
    });

    // A reset asked in a browser of its own: where the answer sends the
    // browser, what the page then says, and how long the answer took.
    async function reset_ask(ctx, email) {
        ctx.client.cookies = new Map();
        const {csrf_token} = await ctx.http_get_json('/auth/status');
        const time0 = performance.now();
        const res = await ctx.client.post_json_no_redirects('/auth/password-reset/request', {email, _csrf: csrf_token});
        const ms = performance.now() - time0;
        const {error} = await ctx.http_get_json('/auth/status');
        return {answer: {location: res.headers.location, error: error ?? null}, ms};
    }

    function mail_slow() {
        const original_send = als.mailer.send;
        mock.method(als.mailer, 'send', async function (params) {
            await new Promise(v => setTimeout(v, MAIL_MS));
            return original_send(params);
        });
    }

    it('Mallory times a reset for Ann and for nobody: one answer, well before the mail', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'pass1234', verified: true});
        mail_slow();

        const ann = await reset_ask(this, 'ann@authwall.test');
        const nobody = await reset_ask(this, 'nobody@authwall.test');

        assert.deepStrictEqual(ann.answer, nobody.answer);
        assert.deepStrictEqual(ann.answer, {location: config.pages.password_reset_notice, error: null});
        assert.ok(ann.ms < MAIL_MS/2, JSON.stringify({ann: ann.ms, nobody: nobody.ms}));

        await this.wait_for_emails(1);
        assert.deepStrictEqual(this.sent_emails.map(v => [v.name, v.to]), [[const_email.password_reset, 'ann@authwall.test']]);
    });

    it('Mallory fires six asks for Ann at once: each reads the notice, and Ann gets one mail [concurrent]', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'pass1234', verified: true});
        mail_slow();
        const {csrf_token} = await this.http_get_json('/auth/status');

        const answers = await Promise.all([1, 2, 3, 4, 5, 6].map(() => this.client.post_json_no_redirects('/auth/password-reset/request', {email: 'ann@authwall.test', _csrf: csrf_token})));
        assert.deepStrictEqual(answers.map(v => v.headers.location), Array(6).fill(config.pages.password_reset_notice));

        // Each ask has settled whether it mails long before a mail lands:
        // one reset is written as mailed, the five others as asked within
        // the minute.
        await this.wait_for_emails(1);
        const events = await db('auth_events').where({event_type: const_auth_event.password_reset_requested});
        assert.deepStrictEqual(events.map(v => v.event_status).sort(), ['noop', 'noop', 'noop', 'noop', 'noop', 'success']);
        assert.deepStrictEqual(this.sent_emails.map(v => v.to), ['ann@authwall.test']);
    });

    it('with the mail service down, Ann\'s ask reads as nobody\'s; the operator finds the failure, and Ann\'s next ask is mailed', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'pass1234', verified: true});
        mock.method(als.mailer, 'send', async function () {
            mock.restoreAll();
            throw new Error('Request failed with status code 500');
        });

        const ann = await reset_ask(this, 'ann@authwall.test');
        const nobody = await reset_ask(this, 'nobody@authwall.test');
        assert.deepStrictEqual(ann.answer, nobody.answer);
        await this.wait_for_log(/\[error_handler\] ⚠️ .*status code 500/);

        await reset_ask(this, 'ann@authwall.test');
        await this.wait_for_emails(1);
        assert.deepStrictEqual(this.sent_emails.map(v => v.to), ['ann@authwall.test']);
    });

});

const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const OPEN = `${config.pages.password_reset_confirm}/open`;
const DEAD = {error: 'Invalid or expired reset link', email: null};

// See dead_reset_link_says_so_as_it_opens.md. The page's part:
// tests/playwright/password-reset-dead-link-told-on-open.spec.js.
describe('Dead reset link says so as it opens | stories', function () {

    // The token of the link Ann is mailed
    async function link_token_mail(ctx) {
        await ctx.add_user({email: 'ann@authwall.test', password: 'forgotten-1'});
        await ctx.http_post_json('/auth/password-reset/request', {email: 'ann@authwall.test'});
        await ctx.wait_for_emails(1);
        return ctx.sent_emails[0].placeholders.token;
    }

    it('a link that works says so, names no address, and still sets her password', async function () {
        const token = await link_token_mail(this);
        assert.deepStrictEqual(await this.http_get_json(urlmod(OPEN, {token})), {error: null, email: null});
        assert.strictEqual((await db('password_reset_tokens').first()).used_at, null);
        assert.ok(!this.written_logs.some(v => v.includes(token)));

        await this.http_post_json('/auth/password-reset/confirm', {token, password: 'anns-new-pass', password_confirm: 'anns-new-pass'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
        await this.assert_password({email: 'ann@authwall.test', password: 'anns-new-pass'});
        assert.deepStrictEqual(await this.http_get_json(urlmod(OPEN, {token})), DEAD);
    });

    it('one past its time, cut short or never sent reads as one used does', async function () {
        const token = await link_token_mail(this);
        assert.deepStrictEqual(await this.http_get_json(urlmod(OPEN, {token: token.slice(0, -1)})), DEAD);
        assert.deepStrictEqual(await this.http_get_json(urlmod(OPEN, {token: 'ab'.repeat(32)})), DEAD);
        await db('password_reset_tokens').update({expires_at: new Date(Date.now() - 1000)});
        assert.deepStrictEqual(await this.http_get_json(urlmod(OPEN, {token})), DEAD);
    });

    it('a link with no token in it, or with two, says it is missing', async function () {
        for (const query of ['', '?token=', '?token[]=a&token[]=b']) {
            assert.deepStrictEqual(await this.http_get_json(`${OPEN}${query}`), {error: 'Missing token', email: null}, query);
        }
    });

    it('with no mail service, it says that a reset is off', async function () {
        const token = await link_token_mail(this);
        config.mailer.enabled = false;
        assert.deepStrictEqual(await this.http_get_json(urlmod(OPEN, {token})), {error: 'Password reset is disabled', email: null});
    });

});

const assert = require('assert');
const config = require('../../../config');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// See confirm_email_mode_is_enforced.md.
describe('Confirm-email mode decides what confirms | stories', function () {

    // Ann asks for the confirmation mail to her address; its link, as a
    // template that prints {{link}} shows it, and its code.
    async function ask_for_the_mail(ctx, email) {
        await ctx.sign_in({email, password: 'anns-pass-123', verified: false});
        await ctx.http_post_json('/auth/email-verify/request');
        await ctx.wait_for_emails(1);
        const {link, code} = ctx.sent_emails[0].placeholders;
        return {link: urlmod(config.pages.email_verify_confirm, {token: new URL(link).searchParams.get('token')}), code};
    }

    async function is_confirmed(ctx) {
        const status = await ctx.http_get_json('/auth/status');
        return Boolean(status.providers.find(v => v.type === 'email').verified_at);
    }

    it('code mode refuses the link, and the code from the same mail still confirms', async function () {
        config.confirm_email.mode = 'code';
        const {link, code} = await ask_for_the_mail(this, 'ann@authwall.test');

        const page = await this.http_get_json(`${config.pages.email_verify_confirm}/open?${new URL(link, config.public_url).searchParams}`);
        assert.deepStrictEqual(page, {error: 'Email verification link is disabled', email: null});
        await this.open_link(link);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: 'Email verification link is disabled'});
        assert.strictEqual(await is_confirmed(this), false);

        await this.http_post_json('/auth/email-verify/confirm', {code});
        assert.strictEqual(await is_confirmed(this), true);
    });

    it('link and link_and_code modes confirm by the link, as before', async function () {
        for (const mode of ['link', 'link_and_code']) {
            config.confirm_email.mode = mode;
            this.client.cookies.clear();
            const {link} = await ask_for_the_mail(this, `ann-${mode}@authwall.test`);
            await this.open_link(link);
            assert.strictEqual(await is_confirmed(this), true, mode);
        }
    });

});

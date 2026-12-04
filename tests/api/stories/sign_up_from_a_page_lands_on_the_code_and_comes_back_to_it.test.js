const assert = require('assert');
const config = require('../../../config');
const mock_facebook = require('../../mock_facebook');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const PAGE = '/reports/q4';

// See sign_up_from_a_page_lands_on_the_code_and_comes_back_to_it.md.
describe('Sign-up from a page lands on the code and comes back to it | stories', function () {

    beforeEach(function () {
        config.confirm_email.required = true;
        config.flows.facebook.enabled = true;
        config.flows.facebook.client_id = 'mocha_facebook_client_id';
        config.flows.facebook.client_secret = 'mocha_facebook_client_secret';
        config.flows.facebook.redirect_url = 'mocha_facebook_redirect_url';
    });

    // A post of the page, answered and not followed.
    async function post(ctx, path, fields = {}) {
        const {csrf_token} = await ctx.http_get_json('/auth/status');
        return ctx.client.post_json_no_redirects(path, {...fields, _csrf: csrf_token});
    }

    function nina_signs_up(ctx, return_url) {
        const fields = {email: 'nina@authwall.test', password: 'ninas-pass-1234', password_confirm: 'ninas-pass-1234'};
        return post(ctx, urlmod(config.pages.sign_up, {return: return_url}), fields);
    }

    async function code_typed(ctx, return_url) {
        await ctx.wait_for_emails(1);
        const {code} = ctx.sent_emails.at(-1).placeholders;
        return post(ctx, urlmod(config.pages.email_verify_confirm, {return: return_url}), {code});
    }

    it('lands Nina\'s sign-up on the code, which brings her back to the report', async function () {
        const signed_up = await nina_signs_up(this, PAGE);
        assert.strictEqual(signed_up.headers.location, urlmod(config.pages.email_verify_notice, {return: PAGE}));

        const confirmed = await code_typed(this, PAGE);
        assert.strictEqual(confirmed.headers.location, PAGE);
        assert.strictEqual((await this.client.get_json_no_redirects(PAGE)).status, 200);
    });

    it('lands Nina\'s Facebook sign-up from the report on the code the same', async function () {
        mock_facebook({email: 'nina@authwall.test'});
        await this.client.get_json_no_redirects(urlmod('/auth/facebook', {return: PAGE}));
        const {oauth_state} = await this.client.get_session();
        const signed_up = await this.client.get_json_no_redirects(urlmod('/auth/facebook/callback', {code: 'fake_code', state: oauth_state}));
        assert.strictEqual(signed_up.headers.location, urlmod(config.pages.email_verify_notice, {return: PAGE}));
    });

    it('takes Nina, held on the report, through Send and the code back to it', async function () {
        await this.sign_in({email: 'nina@authwall.test', password: 'ninas-pass-1234', verified: false});
        const held = await this.client.get_json_no_redirects(PAGE);
        assert.strictEqual(held.headers.location, urlmod(config.pages.email_verify_request, {return: PAGE}));

        const sent = await post(this, urlmod('/auth/email-verify/request', {return: PAGE}));
        assert.strictEqual(sent.headers.location, urlmod(config.pages.email_verify_notice, {return: PAGE}));

        const confirmed = await code_typed(this, PAGE);
        assert.strictEqual(confirmed.headers.location, PAGE);
    });

    it('takes Sam, with no address, from the address he adds there to the code the same', async function () {
        await this.http_post_json('/auth/sign-up', {username: 'sam', password: 'sams-pass-1234', password_confirm: 'sams-pass-1234'});
        const added = await post(this, urlmod('/auth/email/add', {return: PAGE}), {email: 'sam@authwall.test'});
        assert.strictEqual(added.headers.location, urlmod(config.pages.email_verify_notice, {return: PAGE}));
    });

    it('drops a return to another site, as sign-in does', async function () {
        const signed_up = await nina_signs_up(this, 'https://evil.test/');
        assert.strictEqual(signed_up.headers.location, config.pages.email_verify_notice);

        const confirmed = await code_typed(this, 'https://evil.test/');
        assert.strictEqual(confirmed.headers.location, config.pages.email_verify_success);
    });

});

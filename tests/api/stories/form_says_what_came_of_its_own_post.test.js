const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const wait_for_email = require('../../wait_for_email');

const MINUTE = 60*1000;
const NAME_TOO_LONG = 'Display name must be at most 100 characters';
const FORM_TOO_LARGE = 'The form is too large to send: shorten what you typed';
const ASK = 'An account already uses this address and never confirmed it. Yours? Sign in with its password and confirm the address. Not yours? Start a new account: that one is removed.';

// See form_says_what_came_of_its_own_post.md.
describe('A form says what came of its own post | stories', function () {

    // As the page posts: a form's fields with the session's cookie and
    // token, and the header that asks to be told the outcome instead of a
    // redirect.
    async function post_as_the_page(ctx, url, data, headers = {'X-Authwall-Landing': 'ask'}) {
        const {csrf_token} = await ctx.http_get_json('/auth/status');
        return axios.post(url, new URLSearchParams({...data, _csrf: csrf_token}), {
            baseURL: config.public_url,
            headers: {Cookie: Array.from(ctx.client.cookies.values()).join('; '), ...headers},
            maxRedirects: 0,
            validateStatus: () => true,
        });
    }

    it('Ann\'s name refused is told to her save itself, and her other tab reads nothing', async function () {
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass', verified: true});

        const saved = await post_as_the_page(this, '/auth/profile', {display_name: 'x'.repeat(101)});
        assert.deepStrictEqual([saved.status, saved.headers['content-type'], saved.data], [400, 'application/json; charset=utf-8', {error: NAME_TOO_LONG, ask_not_mine: null, is_confirmation_asked: false}]);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: null, display_name: null});
    });

    it('her name accepted is answered with where the page goes', async function () {
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass', verified: true});

        const saved = await post_as_the_page(this, '/auth/profile', {display_name: 'Ann Lee'});
        assert.deepStrictEqual([saved.status, saved.data], [200, {next: config.pages.profile}]);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: null, display_name: 'Ann Lee'});
    });

    it('her password refused is told to her post, signed out or not', async function () {
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass', verified: true});

        const refused = await post_as_the_page(this, '/auth/change-password', {current_password: 'wrong-pass', password: 'new-pass-123', password_confirm: 'new-pass-123'});
        assert.deepStrictEqual([refused.status, refused.data], [401, {error: 'Current password is incorrect', ask_not_mine: null, is_confirmation_asked: false}]);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);

        this.client.cookies.clear();
        const signed_out = await post_as_the_page(this, '/auth/profile', {display_name: 'Ann Lee'});
        assert.deepStrictEqual([signed_out.status, signed_out.data], [401, {error: 'Authentication required', ask_not_mine: null, is_confirmation_asked: false}]);
    });

    it('a code that would remove an account is told to its post with the ask beside it, and only there', async function () {
        config.confirm_email.required = false;
        await this.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'anns-pass', password_confirm: 'anns-pass'});
        const then = new Date(Date.now() - 30*24*60*MINUTE);
        await db('user_identities').update({created_at: then});
        await db('email_verify_tokens').update({created_at: then, expires_at: new Date(then.getTime() + 15*MINUTE)});
        await db('auth_events').update({created_at: then});
        this.client.cookies.clear();
        await this.http_post_json('/auth/magic-link/request', {email: 'ann@corp.test'});
        // By its name: the sign-up's welcome, sent after its answer, may
        // come after it
        const {code} = (await wait_for_email(this.sent_emails, const_email.magic_link)).placeholders;

        const asked = await post_as_the_page(this, '/auth/magic-link/confirm', {email: 'ann@corp.test', code});
        assert.deepStrictEqual([asked.status, asked.data], [409, {error: ASK, ask_not_mine: {href: null}, is_confirmation_asked: false}]);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: null, ask_not_mine: null});
    });

    it('Ann\'s name of 150,000 letters pasted is refused in words a person can act on, and nothing is saved or kept', async function () {
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass', verified: true});

        const saved = await post_as_the_page(this, '/auth/profile', {display_name: 'x'.repeat(150000)});
        assert.deepStrictEqual([saved.status, saved.data], [413, {error: FORM_TOO_LARGE, ask_not_mine: null, is_confirmation_asked: false}]);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: null, display_name: null});
    });

    it('the same name from the browser\'s own form goes back to the page, its words read there', async function () {
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass', verified: true});

        const form = await post_as_the_page(this, '/auth/profile', {display_name: 'x'.repeat(150000)}, {});
        assert.deepStrictEqual([form.status, form.headers.location], [302, config.pages.profile]);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: FORM_TOO_LARGE, display_name: null});
    });

    it('a form posted by the browser itself keeps the redirect, its sentence for the page it lands on', async function () {
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass', verified: true});

        const form = await post_as_the_page(this, '/auth/profile', {display_name: 'x'.repeat(101)}, {});
        assert.deepStrictEqual([form.status, form.headers.location], [302, config.pages.profile]);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, NAME_TOO_LONG);
    });

});

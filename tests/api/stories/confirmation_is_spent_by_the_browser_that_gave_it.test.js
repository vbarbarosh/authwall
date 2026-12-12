const assert = require('assert');
const browser_key_cookie_name = require('../../../src/helpers/browser_key_cookie_name');
const config = require('../../../config');
const db = require('../../../db');

// See confirmation_is_spent_by_the_browser_that_gave_it.md.
describe('A confirmation is spent by the browser that gave it | stories', function () {

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
    });

    function ann_signs_in(ctx) {
        return ctx.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass'});
    }

    function token_labels() {
        return db('personal_access_tokens').pluck('label');
    }

    async function session_custom() {
        return JSON.parse((await db('sessions').whereNotNull('user_id').first()).custom);
    }

    it('Ann confirms creating her token: sent first with her session cookie alone, "create a token" makes none and is asked to confirm, and Ann\'s browser makes hers', async function () {
        await ann_signs_in(this);
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        await this.confirm({password: 'anns-pass'});

        await this.post_with_the_session_alone('/auth/personal-access-tokens', {label: 'mallorys'});
        assert.deepStrictEqual(await token_labels(), []);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Confirm it is you before creating a token');

        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        assert.deepStrictEqual(await token_labels(), ['ci']);
    });

    it('Ann confirms at one host of the cookie\'s domain and creates her token at another, where her browser has the session and not the key: the page there asks her to confirm, she does, and it is made', async function () {
        await ann_signs_in(this);
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        await this.confirm({password: 'anns-pass'});
        this.client.cookies.delete(browser_key_cookie_name());

        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        const status = await this.http_get_json('/auth/status');
        assert.deepStrictEqual([status.error, status.confirmed, status.confirmed_with], ['Confirm it is you before creating a token', false, []]);
        assert.deepStrictEqual(await token_labels(), []);
        await this.confirm({password: 'anns-pass'});
        assert.strictEqual(this.client.cookies.get(browser_key_cookie_name()), `${browser_key_cookie_name()}=${(await session_custom()).browser_key}`);

        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        assert.deepStrictEqual(await token_labels(), ['ci']);
    });

    it('Hal, held at the confirm page with no address yet: his session cookie alone adds none, and Hal\'s browser adds his', async function () {
        config.confirm_email.required = true;
        await this.sign_in({username: 'hal', password: 'hals-pass'});

        await this.post_with_the_session_alone('/auth/email/add', {email: 'mallory@evil.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Sign in again before adding an email');
        assert.deepStrictEqual(await db('user_identities').where({type: 'email'}).pluck('value'), []);

        await this.http_post_json('/auth/email/add', {email: 'hal@authwall.test'});
        assert.deepStrictEqual(await db('user_identities').where({type: 'email'}).pluck('value'), ['hal@authwall.test']);
    });

    it('a cookie of the key\'s name set from another host spends nothing, and beside Ann\'s own does not lock Ann out', async function () {
        await ann_signs_in(this);
        const planted = `${browser_key_cookie_name()}=${'m'.repeat(32)}`;
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        await this.confirm({password: 'anns-pass'});

        const owner = this.client.cookies;
        this.client.cookies = new Map([[config.cookie.name, owner.get(config.cookie.name)], ['planted', planted]]);
        await this.http_post_json('/auth/personal-access-tokens', {label: 'mallorys'});
        assert.deepStrictEqual(await token_labels(), []);

        // A browser sends both, the planted one first or last.
        this.client.cookies = new Map([['planted', planted], ...owner]);
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        assert.deepStrictEqual(await token_labels(), ['ci']);
    });

    it('the key is a cookie of the host, for Authwall\'s own pages, which a script cannot read; the status answer does not carry it', async function () {
        await ann_signs_in(this);
        this.client.cookies.clear();
        const answer = await this.client.post_json_no_redirects('/auth/sign-in', {username: 'ann', password: 'anns-pass', _csrf: (await this.http_get_json('/auth/status')).csrf_token});
        const cookie = answer.headers['set-cookie'].find(v => v.startsWith(`${browser_key_cookie_name()}=`));
        assert.match(cookie, /^authwall\.sid\.browser=[0-9A-Za-z]{32}; Path=\/auth; Max-Age=2592000; HttpOnly; SameSite=Lax$/);
        assert.doesNotMatch(JSON.stringify(await this.http_get_json('/auth/status')), new RegExp(cookie.split(';')[0].split('=')[1]));
    });

    it('a session of before the key gets one with its first proof, and from then on its session cookie alone spends nothing', async function () {
        await ann_signs_in(this);
        const session = await db('sessions').whereNotNull('user_id').first();
        const {browser_key, ...custom} = JSON.parse(session.custom);
        await db('sessions').where({id: session.id}).update({custom: JSON.stringify(custom)});
        this.client.cookies.delete(browser_key_cookie_name());

        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        await this.confirm({password: 'anns-pass'});
        assert.match((await session_custom()).browser_key, /^[0-9A-Za-z]{32}$/);
        assert.notStrictEqual((await session_custom()).browser_key, browser_key);

        await this.post_with_the_session_alone('/auth/personal-access-tokens', {label: 'mallorys'});
        assert.deepStrictEqual(await token_labels(), []);
        await this.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        assert.deepStrictEqual(await token_labels(), ['ci']);
    });

});

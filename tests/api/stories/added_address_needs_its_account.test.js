const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');

const DAY = 24*60*60*1000;

// See added_address_needs_its_account.md.
describe('Added address is confirmed only where its account is signed in | stories', function () {

    async function add_veras_address(_this, {github = true} = {}) {
        const {user_id} = await _this.sign_in({username: 'sam', password: 'sams-pass'});
        await db('user_identities').where({user_id}).update({created_at: new Date(Date.now() - DAY)});
        if (github) {
            const now = new Date();
            await db('user_identities').insert({uid: random_uid_user_identity(), user_id, type: const_user_identity.oauth_github, value: '777', value_normalized: '777', created_at: now, updated_at: now, verified_at: now});
        }
        await _this.mark_confirmed({reason: 'email_add', email: 'vera@corp.test'});
        await _this.http_post_json('/auth/email/add', {email: 'vera@corp.test'});
        const {link} = _this.sent_emails.find(v => v.placeholders?.link).placeholders;
        return {user_id, link: new URL(link).pathname + new URL(link).search};
    }

    function veras_address(user_id) {
        return db('user_identities').where({user_id, type: const_user_identity.email, value_normalized: 'vera@corp.test'}).first();
    }

    it('Vera\'s tap in another browser confirms nothing and sends her to sign in', async function () {
        const {user_id, link} = await add_veras_address(this);
        const sam = new Map(this.client.cookies);

        this.client.cookies.clear();
        const tap = await this.open_link_no_redirects(link);
        assert.strictEqual(tap.headers.location, `${config.pages.sign_in}?return=${encodeURIComponent(link)}`);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Sign in to confirm this address');
        assert.strictEqual((await veras_address(user_id)).verified_at, null);

        // Sam is still signed in; nothing changed hands.
        this.client.cookies = sam;
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

    it('Sam confirms it in his own browser', async function () {
        const {user_id, link} = await add_veras_address(this);
        const tap = await this.open_link_no_redirects(link);
        assert.strictEqual(tap.headers.location, config.pages.email_verify_success);
        assert.ok((await veras_address(user_id)).verified_at);
    });

    it('a tap elsewhere leaves the link for the owner, who signs in on the phone and taps again', async function () {
        const {user_id, link} = await add_veras_address(this);

        this.client.cookies.clear();
        await this.open_link_no_redirects(link);
        await this.http_post_json('/auth/sign-in', {username: 'sam', password: 'sams-pass'});
        const tap = await this.open_link_no_redirects(link);
        assert.strictEqual(tap.headers.location, config.pages.email_verify_success);
        assert.ok((await veras_address(user_id)).verified_at);
    });

    it('a mistyped address leaves an account with a username and nothing linked to its owner', async function () {
        const {user_id, link} = await add_veras_address(this, {github: false});

        this.client.cookies.clear();
        const {token} = Object.fromEntries(new URL(link, config.public_url).searchParams);
        assert.partialDeepStrictEqual(await this.http_get_json(`${config.pages.email_verify_confirm}/open?token=${token}`), {sign_in: true, not_mine: true});
        const tap = await this.open_link_no_redirects(link);
        assert.strictEqual(tap.headers.location, `${config.pages.sign_in}?return=${encodeURIComponent(link)}`);
        assert.strictEqual((await veras_address(user_id)).verified_at, null);

        await this.http_post_json('/auth/sign-in', {username: 'sam', password: 'sams-pass'});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

    it('Vera takes a mistyped address off that account, which goes on without it', async function () {
        const {user_id, link} = await add_veras_address(this, {github: false});

        this.client.cookies.clear();
        const {token} = Object.fromEntries(new URL(link, config.public_url).searchParams);
        await this.http_post_json(`${config.pages.email_verify_confirm}/open`, {token, not_mine: '1'});
        assert.strictEqual(await veras_address(user_id), undefined);
        await this.http_post_json('/auth/sign-in', {username: 'sam', password: 'sams-pass'});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

    it('an account signed up with the address, and a username, is handed over', async function () {
        config.confirm_email.required = true;
        await this.http_post_json('/auth/sign-up', {username: 'sam', email: 'vera@corp.test', password: 'sams-pass', password_confirm: 'sams-pass'});
        const {link} = this.sent_emails.find(v => v.placeholders?.link).placeholders;

        this.client.cookies.clear();
        const tap = await this.open_link_no_redirects(new URL(link).pathname + new URL(link).search);
        assert.match(tap.headers.location, /^\/auth\/password-reset\/confirm\?token=/);
    });

});

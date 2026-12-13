const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const MINUTE = 60*1000;
const ASK = 'An account already uses this address and never confirmed it. Yours? Sign in with its password and confirm the address. Not yours? Start a new account: that one is removed.';
const ASK_GOOGLE = 'An account already uses this address and never confirmed it. Yours? Sign in with its password, then connect Google from your profile. Not yours? Start a new account: that one is removed.';

// See mailbox_proof_asks_before_it_removes_an_account.md.
describe('A proof of the mailbox asks before it removes an account | stories', function () {

    beforeEach(function () {
        config.confirm_email.required = false;
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
    });

    it('the page of the link asks first; nothing is removed, and Ann signs in with her password to the same account', async function () {
        const ann = await sign_up_weeks_ago(this);
        const token = await ask_magic_link(this);

        assert.deepStrictEqual(await this.http_get_json(urlmod('/auth/magic-link/confirm/open', {token})), {
            error: ASK,
            email: 'ann@corp.test',
            sign_in: true,
            not_mine: true,
        });
        // A request made past the page is asked as well, the link unspent.
        await this.http_post_json('/auth/magic-link/confirm/open', {token});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: ASK, ask_not_mine: {href: null}});
        assert.deepStrictEqual((await db('users')).map(v => v.uid), [ann.uid]);
        assert.strictEqual((await db('magic_links').first()).used_at, null);

        await this.http_post_json('/auth/sign-in', {username: 'ann@corp.test', password: 'anns-pass'});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, user_uid: ann.uid});
    });

    it('"Start a new account" on the page of the link removes the account and signs in to a new one', async function () {
        const stranger = await sign_up_weeks_ago(this);
        const token = await ask_magic_link(this);

        await this.http_post_json('/auth/magic-link/confirm/open', {token, not_mine: '1'});

        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {authenticated: true, error: null});
        assert.notStrictEqual(status.user_uid, stranger.uid);
        assert.deepStrictEqual((await db('users')).map(v => v.uid), [status.user_uid]);
        assert.ok((await db('user_identities').where({type: 'email', value_normalized: 'ann@corp.test'}).first()).verified_at);
    });

    it('the mailed code asks the same, and the same code then starts the new account, where one try is allowed too', async function () {
        config.flows.magic_link.max_attempts = 1;
        const stranger = await sign_up_weeks_ago(this);
        await ask_magic_link(this);
        const {code} = this.sent_emails.at(-1).placeholders;

        await this.http_post_json('/auth/magic-link/confirm', {email: 'ann@corp.test', code});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: ASK, ask_not_mine: {href: null}});
        assert.deepStrictEqual((await db('users')).map(v => v.uid), [stranger.uid]);

        await this.http_post_json('/auth/magic-link/confirm', {email: 'ann@corp.test', code, not_mine: '1'});
        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {authenticated: true, error: null});
        assert.deepStrictEqual((await db('users')).map(v => v.uid), [status.user_uid]);
        assert.notStrictEqual(status.user_uid, stranger.uid);
    });

    it('a provider that vouches for the address is asked on the sign-in page; "Start a new account" goes through the provider once more', async function () {
        const stranger = await sign_up_weeks_ago(this);

        await google_sign_in(this, '/auth/google');
        const asked = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(asked, {authenticated: false, error: ASK_GOOGLE});
        assert.match(asked.ask_not_mine.href, /^\/auth\/google\?not_mine=[0-9a-zA-Z]{24}$/);
        assert.deepStrictEqual((await db('users')).map(v => v.uid), [stranger.uid]);

        await google_sign_in(this, asked.ask_not_mine.href);
        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {authenticated: true, error: null});
        assert.deepStrictEqual((await db('users')).map(v => v.uid), [status.user_uid]);
        assert.notStrictEqual(status.user_uid, stranger.uid);
        assert.deepStrictEqual((await db('user_identities').orderBy('id')).map(v => [v.type, Boolean(v.verified_at)]), [['oauth_google', true], ['email', true]]);
    });

    it('a provider start that carries no uid of the ask, or a made one, removes nothing: it is asked again', async function () {
        const ann = await sign_up_weeks_ago(this);

        await google_sign_in(this, '/auth/google');
        await this.http_get_json('/auth/status');
        await google_sign_in(this, '/auth/google?not_mine=1');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: ASK_GOOGLE});
        await google_sign_in(this, '/auth/google');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: ASK_GOOGLE});

        assert.deepStrictEqual((await db('users')).map(v => v.uid), [ann.uid]);
    });

    it('the ask is the same where confirming is required', async function () {
        config.confirm_email.required = true;
        const ann = await sign_up_weeks_ago(this);
        const token = await ask_magic_link(this);

        await this.http_post_json('/auth/magic-link/confirm/open', {token});

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: ASK, ask_not_mine: {href: null}});
        assert.deepStrictEqual((await db('users')).map(v => v.uid), [ann.uid]);
    });

    it('an account with another way in is asked nothing: the address leaves it, and it stays', async function () {
        const bob = await sign_up_weeks_ago(this, {username: 'bob'});
        const token = await ask_magic_link(this);

        assert.deepStrictEqual(await this.http_get_json(urlmod('/auth/magic-link/confirm/open', {token})), {error: null, email: 'ann@corp.test'});
        await this.http_post_json('/auth/magic-link/confirm/open', {token});

        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {authenticated: true, error: null});
        assert.notStrictEqual(status.user_uid, bob.uid);
        assert.deepStrictEqual((await db('users').orderBy('id')).map(v => v.uid), [bob.uid, status.user_uid]);
    });

});

// Someone signs up with ann@corp.test and a password, confirms nothing, and
// weeks pass; the browser is then a new one.
async function sign_up_weeks_ago(test_context, {username = null} = {})
{
    await test_context.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'anns-pass', password_confirm: 'anns-pass'});
    const user = await db('users').first();
    if (username) {
        const now = new Date();
        await db('user_identities').insert({uid: `uid_${username}`, user_id: user.id, type: 'username', value: username, value_normalized: username, created_at: now, updated_at: now, verified_at: now});
    }
    const then = new Date(Date.now() - 30*24*60*MINUTE);
    await db('user_identities').update({created_at: then});
    await db('email_verify_tokens').update({created_at: then, expires_at: new Date(then.getTime() + 15*MINUTE)});
    await db('auth_events').update({created_at: then});
    test_context.client.cookies.clear();
    test_context.sent_emails.splice(0);
    return user;
}

async function ask_magic_link(test_context)
{
    await test_context.http_post_json('/auth/magic-link/request', {email: 'ann@corp.test'});
    return test_context.sent_emails.at(-1).placeholders.token;
}

// Through Google, which vouches for the address; `route` starts the sign-in.
async function google_sign_in(test_context, route)
{
    nock('https://oauth2.googleapis.com').post('/token').reply(200, {access_token: 'fake-token'});
    nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').reply(200, {sub: 'ann-google', name: 'Ann', picture: null, email: 'ann@corp.test', email_verified: true});
    await test_context.client.get_json_no_redirects(route);
    const {oauth_state} = await test_context.client.get_session();
    await test_context.http_get_json(urlmod('/auth/google/callback', {code: 'fake_code', state: oauth_state}));
}

const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const MINUTE = 60*1000;
const ASK = 'An account already uses this address and never confirmed it. Yours? Sign in with its password and confirm the address. Not yours? Start a new account: that one is removed.';
const ASK_GOOGLE = 'An account already uses this address and never confirmed it. Yours? Sign in with its password, then connect Google from your profile. Not yours? Start a new account: that one is removed.';
const ASK_CONNECT = 'An account already uses this address and never confirmed it. Yours? Sign in to it with its password. Not yours? Connect anyway: that one is removed.';
const ASK_CHANGE = 'An account already uses this address and never confirmed it. Yours? Sign in to it with its password. Not yours? Change anyway: that one is removed.';

// See mailbox_proof_asks_before_it_removes_an_account.md.
describe('A proof of the mailbox asks before it removes an account | stories', function () {

    beforeEach(function () {
        config.confirm_email.required = false;
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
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

    it('signed in to another account, Connect Google asks on the profile; "Connect anyway" goes through the provider once more, past the owner\'s confirmation', async function () {
        const ann = await sign_up_weeks_ago(this);
        await this.sign_in({username: 'bea', email: 'bea@corp.test', password: 'beas-pass'});
        const bea = (await this.http_get_json('/auth/status')).user_uid;

        await google_sign_in(this, '/auth/google?connect=1');
        const asked = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(asked, {authenticated: true, user_uid: bea, error: ASK_CONNECT});
        assert.match(asked.ask_not_mine.href, /^\/auth\/google\?not_mine=[0-9a-zA-Z]{24}&connect=1$/);
        assert.deepStrictEqual((await db('users').orderBy('id')).map(v => v.uid), [ann.uid, bea]);
        assert.deepStrictEqual(await db('user_identities').where({type: 'oauth_google'}), []);

        // The Google account is under another address than Bea's own: she
        // confirms it is her, and the answer she gave waits for that.
        await google_sign_in(this, asked.ask_not_mine.href);
        const {confirmation} = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(confirmation, {reason: 'provider_connect', subject: 'ann-google'});
        assert.deepStrictEqual((await db('users').orderBy('id')).map(v => v.uid), [ann.uid, bea]);
        await this.confirm({password: 'beas-pass'});
        await google_sign_in(this, confirmation.next);

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, user_uid: bea, error: null, ask_not_mine: null});
        assert.deepStrictEqual((await db('users')).map(v => v.uid), [bea]);
        assert.deepStrictEqual((await db('user_identities').orderBy('id')).map(v => [v.type, v.value, Boolean(v.verified_at)]), [
            ['username', 'bea', true],
            ['email', 'bea@corp.test', true],
            ['oauth_google', 'ann-google', true],
            ['email', 'ann@corp.test', true],
        ]);
    });

    it('a connect start that carries no uid of the ask, or a made one, removes nothing: it is asked again', async function () {
        const ann = await sign_up_weeks_ago(this);
        await this.sign_in({username: 'bea', password: 'beas-pass'});
        const bea = (await this.http_get_json('/auth/status')).user_uid;
        await this.mark_confirmed({reason: 'provider_connect', provider: 'oauth_google', subject: 'ann-google'});

        await google_sign_in(this, '/auth/google?connect=1');
        await this.http_get_json('/auth/status');
        await google_sign_in(this, '/auth/google?connect=1&not_mine=1');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: ASK_CONNECT});
        await google_sign_in(this, '/auth/google?connect=1');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: ASK_CONNECT});

        assert.deepStrictEqual((await db('users').orderBy('id')).map(v => v.uid), [ann.uid, bea]);
        assert.deepStrictEqual(await db('user_identities').where({type: 'oauth_google'}), []);
    });

    it('an account with no password confirms with the provider it signed in with, and its "Connect anyway" still stands', async function () {
        const ann = await sign_up_weeks_ago(this);
        await google_sign_in(this, '/auth/google', {sub: 'bea-google', email: 'bea@corp.test'});
        const bea = (await this.http_get_json('/auth/status')).user_uid;

        await github_connect(this, '/auth/github?connect=1');
        const asked = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(asked, {authenticated: true, user_uid: bea, error: ASK_CONNECT});
        await github_connect(this, asked.ask_not_mine.href);
        const {confirmation} = await this.http_get_json('/auth/status');
        assert.deepStrictEqual((await db('users').orderBy('id')).map(v => v.uid), [ann.uid, bea]);

        // Google confirms it is Bea, and sends her on to the connect that waits.
        nock('https://oauth2.googleapis.com').post('/token').reply(200, {access_token: 'fake-token'});
        nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').reply(200, {sub: 'bea-google', name: 'Bea', picture: null, email: 'bea@corp.test', email_verified: true});
        await this.client.get_json_no_redirects(await this.confirm_link('/auth/google'));
        const {oauth_state} = await this.client.get_session();
        const confirmed = await this.client.get_json_no_redirects(urlmod('/auth/google/callback', {code: 'fake_code', state: oauth_state})).catch(e => e.response);
        assert.strictEqual(confirmed.headers.location, confirmation.next);
        await github_connect(this, confirmation.next);

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, user_uid: bea, error: null, ask_not_mine: null});
        assert.deepStrictEqual((await db('users')).map(v => v.uid), [bea]);
        assert.deepStrictEqual((await db('user_identities').orderBy('id')).map(v => [v.type, v.value, Boolean(v.verified_at)]), [
            ['oauth_google', 'bea-google', true],
            ['email', 'bea@corp.test', true],
            ['oauth_github', '4242', true],
            ['email', 'ann@corp.test', true],
        ]);
    });

    it('"Yours": Ann signs in with her password and connects Google; she is asked nothing, and her address is confirmed', async function () {
        const ann = await sign_up_weeks_ago(this);
        await this.http_post_json('/auth/sign-in', {username: 'ann@corp.test', password: 'anns-pass'});
        await this.mark_confirmed({reason: 'provider_connect', provider: 'oauth_google', subject: 'ann-google'});

        await google_sign_in(this, '/auth/google?connect=1');

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, user_uid: ann.uid, error: null, ask_not_mine: null});
        assert.deepStrictEqual((await db('user_identities').orderBy('id')).map(v => [v.type, Boolean(v.verified_at)]), [['email', true], ['oauth_google', true]]);
    });

    it('an email change onto the address asks on the page of its link; "Change anyway" removes the account and moves the address', async function () {
        config.confirm_email.required = true;
        const ann = await sign_up_weeks_ago(this);
        await this.sign_in({username: 'bea', email: 'bea@corp.test', password: 'beas-pass'});
        const bea = (await this.http_get_json('/auth/status')).user_uid;
        await this.http_post_json(config.pages.email_change_request, {email: 'ann@corp.test'});
        await this.approve_email_change();
        const {token} = this.sent_emails.findLast(v => v.to === 'ann@corp.test').placeholders;

        assert.deepStrictEqual(await this.http_get_json(urlmod('/auth/email-change/confirm/open', {token})), {
            error: ASK_CHANGE,
            email: 'ann@corp.test',
            not_mine: true,
        });
        // A request made past the page is asked as well, the link unspent.
        await this.http_post_json('/auth/email-change/confirm/open', {token});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: ASK_CHANGE});
        assert.deepStrictEqual((await db('users').orderBy('id')).map(v => v.uid), [ann.uid, bea]);
        assert.strictEqual((await db('email_change_tokens').first()).used_at, null);

        await this.http_post_json('/auth/email-change/confirm/open', {token, not_mine: '1'});

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, user_uid: bea, error: null});
        assert.deepStrictEqual((await db('users')).map(v => v.uid), [bea]);
        assert.deepStrictEqual((await db('user_identities').orderBy('id')).map(v => [v.type, v.value, Boolean(v.verified_at)]), [
            ['username', 'bea', true],
            ['email', 'ann@corp.test', true],
        ]);
    });

    it('Ann opens the link of a change Mallory asked for and presses its button: she is asked, and her account stays', async function () {
        config.confirm_email.required = true;
        const ann = await sign_up_weeks_ago(this);
        await this.sign_in({username: 'mallory', email: 'mallory@corp.test', password: 'mals-pass'});
        const mallory = (await this.http_get_json('/auth/status')).user_uid;
        await this.http_post_json(config.pages.email_change_request, {email: 'ann@corp.test'});
        await this.approve_email_change();
        const {token} = this.sent_emails.findLast(v => v.to === 'ann@corp.test').placeholders;

        // Ann's browser, signed in to nothing: the link came to her mailbox.
        this.client.cookies.clear();
        await this.open_link(urlmod(config.pages.email_change_confirm, {token}));

        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: ASK_CHANGE});
        assert.deepStrictEqual((await db('users').orderBy('id')).map(v => v.uid), [ann.uid, mallory]);
        assert.deepStrictEqual((await db('user_identities').where({value_normalized: 'ann@corp.test'})).map(v => [v.user_id, Boolean(v.verified_at)]), [[ann.id, false]]);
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
    // The sign-up's mail leaves after its answer: waited for, or it lands
    // after the clear and is read as the next one.
    await test_context.wait_for_emails(1);
    test_context.sent_emails.splice(0);
    return user;
}

async function ask_magic_link(test_context)
{
    await test_context.http_post_json('/auth/magic-link/request', {email: 'ann@corp.test'});
    return test_context.sent_emails.at(-1).placeholders.token;
}

// Through Google, which vouches for the address; `route` starts the sign-in.
async function google_sign_in(test_context, route, {sub = 'ann-google', email = 'ann@corp.test'} = {})
{
    nock('https://oauth2.googleapis.com').post('/token').reply(200, {access_token: 'fake-token'});
    nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').reply(200, {sub, name: 'Ann', picture: null, email, email_verified: true});
    await test_context.client.get_json_no_redirects(route);
    const {oauth_state} = await test_context.client.get_session();
    await test_context.http_get_json(urlmod('/auth/google/callback', {code: 'fake_code', state: oauth_state}));
}

// Through GitHub, which lists ann@corp.test as verified; `route` starts the connect.
async function github_connect(test_context, route)
{
    nock('https://github.com').post('/login/oauth/access_token').reply(200, {access_token: 'fake-token', token_type: 'bearer', scope: 'user:email'});
    nock('https://api.github.com').get('/user').reply(200, {id: 4242, name: 'Ann', avatar_url: null});
    nock('https://api.github.com').get('/user/emails').reply(200, [{email: 'ann@corp.test', primary: true, verified: true, visibility: 'private'}]);
    await test_context.client.get_json_no_redirects(route);
    const {oauth_state} = await test_context.client.get_session();
    await test_context.http_get_json(urlmod('/auth/github/callback', {code: 'fake_code', state: oauth_state}));
}

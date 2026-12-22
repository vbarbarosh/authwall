const assert = require('assert');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const wait_for_email = require('../../wait_for_email');

const ANN = {username: 'ann', email: 'ann@authwall.test', password: 'anns-pass-123'};
const ANNS_GITHUB = {id: 1001, name: 'Ann', email: 'ann@home.test'};
const MALLORYS_GITHUB = {id: 9119, name: 'Mallory', email: 'mallory@evil.test'};
const REFUSED = 'Your password is not enough to connect an account: confirm with the code sent to your primary address';

// See password_alone_connects_no_account.md.
describe('Password alone connects no account | stories', function () {

    beforeEach(function () {
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
    });

    it('Mallory knows Ann\'s password: her GitHub is not connected, and Ann\'s reset ends it', async function () {
        const {user_id} = await this.sign_in(ANN);
        const ann = await db('users').where({id: user_id}).first();
        await github(this, '/auth/github?connect=1', MALLORYS_GITHUB);
        assert.strictEqual((await wait_for_email(this.sent_emails, const_email.confirm_code)).to, 'ann@authwall.test');

        // A wrong password is told the same: the answer is no word on
        // it.
        for (const password of [ANN.password, 'a-guess-1234']) {
            await this.http_post_json('/auth/confirm', {...await this.confirmation_shown(), password});
            assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: REFUSED, confirmed: false});
        }
        await github(this, '/auth/github?connect=1', MALLORYS_GITHUB);
        assert.deepStrictEqual(await github_ids(user_id), []);

        this.client.cookies.clear();
        await reset_password(this, 'ann@authwall.test', 'anns-new-pass-456');
        await github(this, '/auth/github', MALLORYS_GITHUB);
        const mallory = await this.http_get_json('/auth/status');
        assert.strictEqual(mallory.authenticated, true);
        assert.notStrictEqual(mallory.user_uid, ann.uid);
    });

    it('Ann connects her GitHub of another address with the code, and keeps it after a reset', async function () {
        const {user_id} = await this.sign_in(ANN);
        const {uid} = await db('users').where({id: user_id}).first();
        await github(this, '/auth/github?connect=1', ANNS_GITHUB);
        await this.confirm();
        await github(this, '/auth/github?connect=1', ANNS_GITHUB);
        assert.deepStrictEqual(await github_ids(user_id), ['1001']);

        this.client.cookies.clear();
        await reset_password(this, 'ann@authwall.test', 'anns-new-pass-456');
        await github(this, '/auth/github', ANNS_GITHUB);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, user_uid: uid});
    });

    it('a password given before the code was asked for connects nothing', async function () {
        const {user_id} = await this.sign_in(ANN);
        const confirmed_for = {reason: 'provider_connect', provider: 'oauth_github', subject: String(MALLORYS_GITHUB.id)};
        await this.client.add_to_session({confirmed_at: new Date().toJSON(), confirmed_for, confirmed_with: ['password']});
        await github(this, '/auth/github?connect=1', MALLORYS_GITHUB);
        assert.deepStrictEqual(await github_ids(user_id), []);
    });

    it('with no mailer the password confirms, for no code can come', async function () {
        config.mailer.enabled = false;
        await this.add_user(ANN);
        await this.http_post_json('/auth/sign-in', ANN);
        await connect_with_password(this, ANNS_GITHUB);
        assert.deepStrictEqual(await db('user_identities').where({type: 'oauth_github'}).pluck('value'), ['1001']);
    });

    it('Ann lost her mailbox: she removes the address with her password, then connects with it', async function () {
        const {user_id} = await this.sign_in(ANN);
        await this.http_post_json('/auth/email/remove');
        await this.confirm({password: ANN.password});
        await this.http_post_json('/auth/email/remove');
        assert.ok(await wait_for_email(this.sent_emails, const_email.email_removed), 'the address removed should be told');

        await connect_with_password(this, ANNS_GITHUB);
        assert.deepStrictEqual(await github_ids(user_id), ['1001']);
    });

});

// GitHub answers as `account`: a connect or a sign-in, by its start.
async function github(ctx, start, {id, name, email})
{
    nock.cleanAll();
    nock('https://github.com').post('/login/oauth/access_token').reply(200, {access_token: 'fake-token', token_type: 'bearer', scope: 'user:email'});
    nock('https://api.github.com').get('/user').reply(200, {id, name, avatar_url: null});
    nock('https://api.github.com').get('/user/emails').reply(200, [{email, primary: true, verified: true, visibility: 'private'}]);
    await ctx.client.get_json_no_redirects(start);
    const {oauth_state} = await ctx.client.get_session();
    await ctx.http_get_json(urlmod('/auth/github/callback', {code: 'fake_code', state: oauth_state}));
}

async function connect_with_password(ctx, account)
{
    await github(ctx, '/auth/github?connect=1', account);
    await ctx.confirm({password: ANN.password});
    await github(ctx, '/auth/github?connect=1', account);
}

async function github_ids(user_id)
{
    return db('user_identities').where({user_id, type: 'oauth_github'}).pluck('value');
}

async function reset_password(ctx, email, password)
{
    await ctx.http_post_json('/auth/password-reset/request', {email});
    const {token} = (await wait_for_email(ctx.sent_emails, const_email.password_reset)).placeholders;
    await ctx.http_post_json('/auth/password-reset/confirm', {token, password, password_confirm: password});
    assert.strictEqual((await ctx.http_get_json('/auth/status')).error, null);
}

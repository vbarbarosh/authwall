const assert = require('assert');
const config = require('../../../config');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const HOME = {email: 'ann@home.test', primary: true, verified: true, visibility: 'private'};
const WORK = {email: 'ann@work.test', primary: false, verified: true, visibility: null};

// See github_sign_in_keeps_every_verified_address.md.
describe('GitHub sign-in keeps every verified address | stories', function () {

    beforeEach(function () {
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
    });

    it('keeps both verified addresses at sign-up, GitHub\'s primary as the primary', async function () {
        mock_github([WORK, HOME]);
        await github_callback(this, '/auth/github');
        const status = await this.http_get_json('/auth/status');
        assert.deepStrictEqual(emails(status), [['ann@home.test', true], ['ann@work.test', true]]);
        assert.strictEqual(status.providers.find(v => v.primary_at).value, 'ann@home.test');
    });

    it('opens the GitHub account by a sign-in link to the second address', async function () {
        mock_github([HOME, WORK]);
        await github_callback(this, '/auth/github');
        const {user_uid} = await this.http_get_json('/auth/status');
        this.client.cookies.clear();
        // GitHub's welcome leaves after the answer: waited for, or it lands
        // after the clear and is read as the sign-in link's mail.
        await this.wait_for_emails(1);
        this.sent_emails.splice(0);

        await this.http_post_json('/auth/magic-link/request', {email: 'ann@work.test'});
        await this.wait_for_emails(1);
        await this.open_link(urlmod('/auth/magic-link/confirm', {token: this.sent_emails[0].placeholders.token}));

        assert.strictEqual((await this.http_get_json('/auth/status')).user_uid, user_uid);
    });

    it('confirms at a connect the account\'s own pending copy of the second address', async function () {
        config.confirm_email.required = false;
        await this.http_post_json('/auth/sign-up', {email: 'ann@work.test', password: 'ann-pass-1234', password_confirm: 'ann-pass-1234'});
        mock_github([HOME, WORK]);
        await github_callback(this, '/auth/github?connect=1');
        await this.confirm({password: 'ann-pass-1234'});
        mock_github([HOME, WORK]);
        await github_callback(this, '/auth/github?connect=1');
        const status = await this.http_get_json('/auth/status');
        assert.ok(status.providers.find(v => v.type === 'oauth_github'));
        assert.deepStrictEqual(emails(status), [['ann@home.test', true], ['ann@work.test', true]]);
    });

    it('leaves an address another account holds with it, at a connect', async function () {
        config.confirm_email.required = false;
        mock_github([{...WORK, primary: true}], 5151);
        await github_callback(this, '/auth/github');
        const bob = (await this.http_get_json('/auth/status')).user_uid;
        this.client.cookies.clear();

        await this.http_post_json('/auth/sign-up', {email: 'ann@home.test', password: 'ann-pass-1234', password_confirm: 'ann-pass-1234'});
        mock_github([HOME, WORK]);
        await github_callback(this, '/auth/github?connect=1');
        await this.confirm({password: 'ann-pass-1234'});
        mock_github([HOME, WORK]);
        await github_callback(this, '/auth/github?connect=1');
        assert.deepStrictEqual(emails(await this.http_get_json('/auth/status')), [['ann@home.test', true]]);

        this.client.cookies.clear();
        // Bob's welcome, Ann's and the notice of the connect leave after their
        // answers: all three waited for, or one lands after the clear and is
        // read as the sign-in link's mail.
        await this.wait_for_emails(3);
        this.sent_emails.splice(0);
        await this.http_post_json('/auth/magic-link/request', {email: 'ann@work.test'});
        await this.wait_for_emails(1);
        await this.open_link(urlmod('/auth/magic-link/confirm', {token: this.sent_emails[0].placeholders.token}));
        assert.strictEqual((await this.http_get_json('/auth/status')).user_uid, bob);
    });

    it('leaves out an address GitHub lists unverified', async function () {
        mock_github([HOME, {...WORK, verified: false}]);
        await github_callback(this, '/auth/github');
        assert.deepStrictEqual(emails(await this.http_get_json('/auth/status')), [['ann@home.test', true]]);
    });

});

// GitHub as its API answers: a token, the user (Ann's, or the id given), and
// the addresses given.
function mock_github(user_emails, id = 4242)
{
    nock.cleanAll();
    nock('https://github.com').post('/login/oauth/access_token').reply(200, {access_token: 'fake-token', token_type: 'bearer', scope: 'user:email'});
    nock('https://api.github.com').get('/user').reply(200, {id, name: 'Ann', avatar_url: null});
    nock('https://api.github.com').get('/user/emails').reply(200, user_emails);
}

// "Sign in with GitHub" from the page given, and GitHub's way back.
async function github_callback(t, start)
{
    await t.client.get_json_no_redirects(start);
    await t.http_get_json(urlmod('/auth/github/callback', {code: 'fake_code', state: await t.client.get_session().then(v => v.oauth_state)}));
}

// The account's addresses as [value, confirmed], sorted.
function emails(status)
{
    return status.providers.filter(v => v.type === 'email').map(v => [v.value, Boolean(v.verified_at)]).sort();
}

const assert = require('assert');
const config = require('../../../config');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

function mock_github(id, email)
{
    nock('https://github.com')
        .post('/login/oauth/access_token')
        .reply(200, {access_token: 'fake-token', token_type: 'bearer', scope: 'user:email'});
    nock('https://api.github.com')
        .get('/user')
        .reply(200, {id, name: 'GitHub User', avatar_url: null});
    nock('https://api.github.com')
        .get('/user/emails')
        .reply(200, [{email, primary: true, verified: true, visibility: 'private'}]);
}

// See denied_address_with_a_tag_is_refused.md.
describe('Denied address with a +tag is refused | stories', function () {

    beforeEach(function () {
        config.access.allowed_domains = ['corp.test'];
        config.access.denied_emails = ['bad@corp.test'];
        config.confirm_email.required = true;
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
        config.flows.magic_link.mode = 'code';
    });

    afterEach(function () {
        nock.cleanAll();
    });

    it('Bob signs up as bad+1@corp.test and is refused', async function () {
        await this.http_post_json('/auth/sign-up', {email: 'bad+1@corp.test', password: 'pass-12345678', password_confirm: 'pass-12345678'}).catch(() => null);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Email is not allowed');
    });

    it('Bob, denied as bad+work@corp.test, signs up as bad@corp.test and is refused', async function () {
        config.access.denied_emails = ['bad+work@corp.test'];
        await this.http_post_json('/auth/sign-up', {email: 'bad@corp.test', password: 'pass-12345678', password_confirm: 'pass-12345678'}).catch(() => null);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Email is not allowed');
    });

    it('Bob, denied as bad+work@corp.test, signs up as bad+home@corp.test and is refused', async function () {
        config.access.denied_emails = ['bad+work@corp.test'];
        await this.http_post_json('/auth/sign-up', {email: 'bad+home@corp.test', password: 'pass-12345678', password_confirm: 'pass-12345678'}).catch(() => null);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Email is not allowed');
    });

    it('Bob asks for a magic link to bad+x@corp.test and is refused, nothing mailed', async function () {
        await this.http_post_json('/auth/magic-link/request', {email: 'bad+x@corp.test'}).catch(() => null);
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.authenticated, false);
        assert.strictEqual(status.error, 'Email is not allowed');
        assert.strictEqual(this.sent_emails.length, 0);
    });

    it('Bob signs in with GitHub, which gives bad+gh@corp.test, and is refused', async function () {
        mock_github(888, 'bad+gh@corp.test');
        await this.client.get_json_no_redirects('/auth/github');
        const sess = await this.client.get_session();
        await this.client.get_json(urlmod('/auth/github/callback', {state: sess.oauth_state, code: 'fake_code'}));
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email is not allowed'});
    });

    it('Bob\'s account from before the rule, holding bad+1@corp.test, is refused at sign-in, as bad@corp.test is', async function () {
        await this.add_user({email: 'bad+1@corp.test', password: 'pass-12345678'});
        await this.http_post_json('/auth/sign-in', {username: 'bad+1@corp.test', password: 'pass-12345678'}).catch(() => null);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email is not allowed'});
    });

    it('the session that account made before the rule is turned away from the app', async function () {
        config.access.denied_emails = [];
        await this.sign_in({email: 'bad+1@corp.test', password: 'pass-12345678'});
        assert.strictEqual((await this.client.get_json_no_redirects('/private/page')).status, 200);

        config.access.denied_emails = ['bad@corp.test'];
        const refused = await this.client.get_json_no_redirects('/private/page');
        assert.strictEqual(refused.status, 302);
        assert.match(refused.headers.location, /^\/auth\/sign-in\b/);
    });

    it('other+1@corp.test, not denied, signs up as before', async function () {
        await this.http_post_json('/auth/sign-up', {email: 'other+1@corp.test', password: 'pass-12345678', password_confirm: 'pass-12345678'}).catch(() => null);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
    });

    it('+15557654321@corp.test signs up where +15551234567@corp.test is denied', async function () {
        config.access.denied_emails = ['+15551234567@corp.test'];
        await this.http_post_json('/auth/sign-up', {email: '+15557654321@corp.test', password: 'pass-12345678', password_confirm: 'pass-12345678'}).catch(() => null);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
    });

    it('an allow list stays exact: foo+1@corp.test is refused where only foo@corp.test is allowed', async function () {
        config.access.allowed_domains = [];
        config.access.allowed_emails = ['foo@corp.test'];
        await this.http_post_json('/auth/sign-up', {email: 'foo+1@corp.test', password: 'pass-12345678', password_confirm: 'pass-12345678'}).catch(() => null);
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Email is not allowed');
    });

});

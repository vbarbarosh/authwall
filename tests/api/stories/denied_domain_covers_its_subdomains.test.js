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

// See denied_domain_covers_its_subdomains.md.
describe('Denied domain covers its subdomains | stories', function () {

    beforeEach(function () {
        config.access.denied_domains = ['evil.test'];
        config.confirm_email.required = true;
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
        config.flows.magic_link.mode = 'code';
    });

    afterEach(function () {
        nock.cleanAll();
    });

    async function sign_up(_this, email) {
        await _this.http_post_json('/auth/sign-up', {email, password: 'pass-12345678', password_confirm: 'pass-12345678'}).catch(() => null);
        return _this.http_get_json('/auth/status');
    }

    it('Eve signs up as eve@mail.evil.test and is refused', async function () {
        assert.strictEqual((await sign_up(this, 'eve@mail.evil.test')).error, 'Email domain is not allowed');
    });

    it('Eve asks for a magic link to eve@a.b.evil.test and is refused, nothing mailed', async function () {
        await this.http_post_json('/auth/magic-link/request', {email: 'eve@a.b.evil.test'}).catch(() => null);
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.authenticated, false);
        assert.strictEqual(status.error, 'Email domain is not allowed');
        assert.strictEqual(this.sent_emails.length, 0);
    });

    it('Eve signs in with GitHub, which gives eve@mail.evil.test, and is refused', async function () {
        mock_github(889, 'eve@mail.evil.test');
        await this.client.get_json_no_redirects('/auth/github');
        const sess = await this.client.get_session();
        await this.client.get_json(urlmod('/auth/github/callback', {state: sess.oauth_state, code: 'fake_code'}));
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email domain is not allowed'});
    });

    it('the session Eve\'s account made before the rule is turned away from the app', async function () {
        config.access.denied_domains = [];
        await this.sign_in({email: 'eve@mail.evil.test', password: 'pass-12345678'});
        assert.strictEqual((await this.client.get_json_no_redirects('/private/page')).status, 200);

        config.access.denied_domains = ['evil.test'];
        const refused = await this.client.get_json_no_redirects('/private/page');
        assert.strictEqual(refused.status, 302);
        assert.match(refused.headers.location, /^\/auth\/sign-in\b/);
    });

    it('ann@notevil.test, whose domain only ends like the denied one, signs up as before', async function () {
        assert.strictEqual((await sign_up(this, 'ann@notevil.test')).error, null);
    });

    it('an allowed address at a subdomain of the denied domain still signs up', async function () {
        config.access.allowed_emails = ['ann@mail.evil.test'];
        assert.strictEqual((await sign_up(this, 'ann@mail.evil.test')).error, null);
    });

    it('an allowed domain stays exact: bea@eng.corp.test is refused where only corp.test is allowed', async function () {
        config.access.denied_domains = [];
        config.access.allowed_domains = ['corp.test'];
        assert.strictEqual((await sign_up(this, 'bea@eng.corp.test')).error, 'Email domain is not allowed');
    });

});

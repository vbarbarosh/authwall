const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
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

// See denied_address_in_another_spelling_is_refused.md.
describe('Denied address in another spelling is refused | stories', function () {

    beforeEach(function () {
        config.access.denied_emails = ['bad@gmail.com'];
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

    it('Bob signs up as bad@googlemail.com, Gmail\'s other name for his mailbox, and is refused', async function () {
        assert.strictEqual((await sign_up(this, 'bad@googlemail.com')).error, 'Email is not allowed');
    });

    it('Bob signs up as b.a.d@gmail.com., his mailbox with a final dot, and is refused', async function () {
        assert.strictEqual((await sign_up(this, 'b.a.d@gmail.com.')).error, 'Email is not allowed');
    });

    it('Bob signs in with GitHub, which gives b.a.d+gh@googlemail.com, and is refused', async function () {
        mock_github(890, 'b.a.d+gh@googlemail.com');
        await this.client.get_json_no_redirects('/auth/github');
        const sess = await this.client.get_session();
        await this.client.get_json(urlmod('/auth/github/callback', {state: sess.oauth_state, code: 'fake_code'}));
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email is not allowed'});
    });

    it('Bob\'s account from before the rule, holding bad@googlemail.com, is refused at sign-in', async function () {
        await this.add_user({email: 'bad@googlemail.com', password: 'pass-12345678'});
        await this.http_post_json('/auth/sign-in', {username: 'bad@googlemail.com', password: 'pass-12345678'}).catch(() => null);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email is not allowed'});
    });

    it('Eve asks for a magic link to eve@evil.test. and is refused, nothing mailed', async function () {
        await this.http_post_json('/auth/magic-link/request', {email: 'eve@evil.test.'}).catch(() => null);
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.authenticated, false);
        assert.strictEqual(status.error, 'Email domain is not allowed');
        assert.strictEqual(this.sent_emails.length, 0);
    });

    it('with gmail.com denied, googlemail.com is refused, and the other way round', async function () {
        config.access.denied_emails = [];
        config.access.denied_domains = ['gmail.com'];
        assert.strictEqual((await sign_up(this, 'ann@googlemail.com')).error, 'Email domain is not allowed');
        config.access.denied_domains = ['googlemail.com'];
        assert.strictEqual((await sign_up(this, 'bea@gmail.com')).error, 'Email domain is not allowed');
    });

    it('sam@googlemail.com, not denied, signs up and is stored at googlemail.com, as he typed it', async function () {
        assert.strictEqual((await sign_up(this, 'sam@googlemail.com')).error, null);
        const values = await db('user_identities').where({type: const_user_identity.email}).pluck('value_normalized');
        assert.deepStrictEqual(values, ['sam@googlemail.com']);
    });

    it('the allow lists stay exact: ann@googlemail.com and ann@gmail.com. are refused where ann@gmail.com is allowed', async function () {
        config.access.allowed_emails = ['ann@gmail.com'];
        for (const email of ['ann@googlemail.com', 'ann@gmail.com.']) {
            assert.strictEqual((await sign_up(this, email)).error, 'Email is not allowed', email);
        }
    });

});

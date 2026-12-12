const assert = require('assert');
const config = require('../../../config');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// See mail_with_nowhere_to_go_is_no_error.md
describe('Mail with nowhere to go is no error | stories', function () {

    beforeEach(function () {
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
    });

    it('signs Ann up by her username, sends no welcome and reports no error', async function () {
        await this.http_post_json('/auth/sign-up', {username: 'ann', password: 'pass1234', password_confirm: 'pass1234'});
        await mail_turn_wait();

        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.authenticated, true);
        assert.deepStrictEqual(this.sent_emails, []);
        assert.deepStrictEqual(error_lines(this.written_logs), []);
    });

    it('signs Bea up with GitHub, which gives no address of hers, sends no welcome and reports no error', async function () {
        nock('https://github.com').post('/login/oauth/access_token').reply(200, {access_token: 'token', token_type: 'bearer'});
        nock('https://api.github.com').get('/user').reply(200, {id: 9919, name: 'Bea', avatar_url: null});
        nock('https://api.github.com').get('/user/emails').reply(200, []);

        await this.client.get_json_no_redirects('/auth/github');
        const session = await this.client.get_session();
        await this.http_get_json(urlmod('/auth/github/callback', {code: 'code', state: session.oauth_state}));
        await mail_turn_wait();

        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.authenticated, true);
        assert.deepStrictEqual(this.sent_emails, []);
        assert.deepStrictEqual(error_lines(this.written_logs), []);
    });

    it('changes the password of Ann, who has a username only, sends no notice and reports no error', async function () {
        await this.add_user({username: 'ann', password: 'pass1234'});
        await this.http_post_json('/auth/sign-in', {username: 'ann', password: 'pass1234'});
        await this.http_post_json('/auth/change-password', {current_password: 'pass1234', password: 'pass5678', password_confirm: 'pass5678'});
        await mail_turn_wait();

        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.error, null);
        assert.deepStrictEqual(this.sent_emails, []);
        assert.deepStrictEqual(error_lines(this.written_logs), []);
    });

    it('signs in Cid, whose only address is not confirmed, sends no notice there and reports no error', async function () {
        await this.add_user({email: 'cid@authwall.test', password: 'pass1234', verified: false});
        await this.http_post_json('/auth/sign-in', {username: 'cid@authwall.test', password: 'pass1234'});
        await mail_turn_wait();

        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.authenticated, true);
        assert.deepStrictEqual(this.sent_emails, []);
        assert.deepStrictEqual(error_lines(this.written_logs), []);
    });

});

// The lines the error handler wrote
function error_lines(written_logs)
{
    return written_logs.filter(v => String(v).includes('[error_handler]'));
}

// A mail leaves after the answer: until its turn has passed
async function mail_turn_wait()
{
    await new Promise(v => setTimeout(v, 100));
}

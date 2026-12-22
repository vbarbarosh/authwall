const assert = require('assert');
const config = require('../../../config');

// See back_after_sign_out_shows_no_page_of_the_app.md. The browser's part:
// tests/playwright/back-after-sign-out-to-an-app-page.spec.js and
// tests/playwright/back-after-the-account-is-removed.spec.js.
describe('Back after sign-out shows no page of the app | stories', function () {

    beforeEach(function () {
        config.optional_auth_paths = ['/landing'];
    });

    for (const [query, location] of [['', '/auth/sign-in'], ['?return=%2Flanding', '/landing']]) {
        it(`the answer to a sign-out at /auth/sign-out${query} drops the browser's copies`, async function () {
            await this.sign_in({username: 'ann', password: 'anns-pass'});
            const answer = await post(this.client, `/auth/sign-out${query}`, {});
            assert.strictEqual(answer.headers.location, location);
            assert.strictEqual(answer.headers['clear-site-data'], '"cache"');
        });
    }

    it('the answer to a removed account drops them, once the removal is confirmed', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass'});
        const asked = await post(this.client, '/auth/account/remove', {confirmation: 'DELETE'});
        assert.strictEqual(asked.headers['clear-site-data'], undefined);
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);

        await this.confirm({password: 'anns-pass'});
        const removed = await post(this.client, '/auth/account/remove', {confirmation: 'DELETE'});
        assert.strictEqual(removed.headers.location, '/auth/sign-in');
        assert.strictEqual(removed.headers['clear-site-data'], '"cache"');
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);
    });

    it('an answer that leaves Ann signed in drops nothing: a post refused, and a page of the app', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass'});
        for (const path of ['/auth/sign-out', '/auth/account/remove']) {
            const refused = await this.client.post_json_no_redirects(path, {_csrf: 'wrong', confirmation: 'DELETE'});
            assert.strictEqual(refused.headers['clear-site-data'], undefined, path);
        }
        const page = await this.client.get_json_no_redirects('/wiki/salaries');
        assert.strictEqual(page.headers['clear-site-data'], undefined);
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

});

async function post(client, path, fields)
{
    const {csrf_token} = await client.get_json('/auth/status');
    return client.post_json_no_redirects(path, {...fields, _csrf: csrf_token});
}

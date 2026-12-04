const assert = require('assert');
const config = require('../../../config');

// See sign_out_link_comes_back_to_its_page.md. The page's part, the Sign out
// button posting its return: tests/playwright/sign-out-with-a-return-comes-back.spec.js.
describe('Sign-out link comes back to its page | stories', function () {

    beforeEach(function () {
        config.optional_auth_paths = ['/landing'];
    });

    async function sign_out(client, query) {
        const {csrf_token} = await client.get_json('/auth/status');
        return client.post_json_no_redirects(`/auth/sign-out${query}`, {_csrf: csrf_token});
    }

    it('brings Paula back to the front page, signed out', async function () {
        await this.sign_in({username: 'paula', password: 'paulas-pass'});
        const answer = await sign_out(this.client, '?return=%2Flanding');
        assert.strictEqual(answer.headers.location, '/landing');
        const page = await this.http_get_json('/landing');
        assert.strictEqual(page.url, '/landing');
        assert.deepStrictEqual(Object.keys(page.headers).filter(v => v.startsWith('x-auth-')), []);
    });

    it('sends Paula from a page that needs a sign-in to the sign-in form, which comes back to it', async function () {
        await this.sign_in({username: 'paula', password: 'paulas-pass'});
        const answer = await sign_out(this.client, '?return=%2Fapp%2Fnotes');
        assert.strictEqual(answer.headers.location, '/app/notes');
        const page = await this.client.get_json_no_redirects('/app/notes');
        assert.strictEqual(page.headers.location, '/auth/sign-in?return=%2Fapp%2Fnotes');
    });

    for (const query of ['', '?return=%2F%2Fevil.test%2F', '?return=https%3A%2F%2Fevil.test%2F']) {
        it(`sends Paula to the sign-in form from /auth/sign-out${query}`, async function () {
            await this.sign_in({username: 'paula', password: 'paulas-pass'});
            const answer = await sign_out(this.client, query);
            assert.strictEqual(answer.headers.location, config.pages.sign_in);
        });
    }

});

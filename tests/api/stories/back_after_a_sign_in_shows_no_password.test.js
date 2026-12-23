const assert = require('assert');
const config = require('../../../config');

// See back_after_a_sign_in_shows_no_password.md. The browser's part:
// tests/playwright/back-after-a-sign-in.spec.js.
describe('Back after a sign-in shows no password | stories', function () {

    it('the browser keeps no page of Authwall\'s, a visitor\'s or Ann\'s', async function () {
        const paths = Object.values(config.pages);
        const read_by_a_visitor = await pages_read(this.client, paths);
        await this.sign_in({username: 'ann', password: 'anns-pass'});
        const read_by_ann = await pages_read(this.client, paths);

        // Each of them is shown to one or the other: the rest are redirects.
        assert.deepStrictEqual(paths.filter(v => !read_by_a_visitor.has(v) && !read_by_ann.has(v)), []);
        for (const [path, headers] of [...read_by_a_visitor, ...read_by_ann]) {
            assert.strictEqual(headers['cache-control'], 'no-store', path);
        }
    });

    it('someone signed in goes on from the sign-in and sign-up forms to where they were going', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass'});
        for (const path of [config.pages.sign_in, config.pages.sign_up]) {
            const answer = await this.client.get_json_no_redirects(`${path}?return=%2Fwiki%2Fsalaries`);
            assert.strictEqual(answer.headers.location, '/wiki/salaries', path);
        }
    });

});

// The headers of each page shown, by its path: a redirect shows none.
async function pages_read(client, paths)
{
    const out = new Map();
    for (const path of paths) {
        const answer = await client.get_json_no_redirects(path);
        if (!answer.headers.location) {
            out.set(path, answer.headers);
        }
    }
    return out;
}

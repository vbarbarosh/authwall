const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');

// See link_from_another_site_keeps_a_strict_session.md.
describe('Link from another site keeps a strict session | stories', function () {

    beforeEach(function () {
        config.cookie.same_site = 'strict';
    });

    it('leaves Ann signed in after a link in a chat: it opens sign-in, and the page she opens next is the app\'s', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass-123'});

        assert.strictEqual(await visit_from_another_site(this.client, '/notes/3'), '/auth/sign-in?return=%2Fnotes%2F3');

        assert.strictEqual((await this.http_get_json('/notes/4')).url, '/notes/4');
        assert.strictEqual((await db('sessions')).length, 1);
    });

    it('confirms Ann\'s address by the link in her mail, in the browser she signed up in', async function () {
        await this.sign_in({email: 'ann@corp.test', password: 'anns-pass-123', verified: false});
        await this.http_post_json('/auth/email-verify/request', {});
        await this.wait_for_emails(1);
        const {pathname, search} = new URL(this.sent_emails[0].placeholders.link);

        await visit_from_another_site(this.client, `${pathname}${search}`);

        const {error, handover} = await this.http_get_json(`${pathname}/open${search}`);
        assert.deepStrictEqual({error, handover}, {error: null, handover: false});
    });

});

// A visit another site starts, as a browser with a strict cookie makes it:
// no cookie goes with it or with its redirects, and a cookie its answers
// set takes the place of the browser's own. Returns the address it ends at.
async function visit_from_another_site(client, path)
{
    let url = new URL(path, config.public_url);
    while (true) {
        const response = await fetch(url, {redirect: 'manual', headers: {'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate'}});
        await response.text();
        for (const set_cookie of response.headers.getSetCookie()) {
            const pair = set_cookie.split(';')[0];
            client.cookies.set(pair.split('=')[0], pair);
        }
        const location = response.headers.get('location');
        if (!location) {
            return `${url.pathname}${url.search}`;
        }
        url = new URL(location, url);
    }
}

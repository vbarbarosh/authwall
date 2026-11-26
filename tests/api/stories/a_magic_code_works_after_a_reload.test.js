const assert = require('assert');
const db = require('../../../db');

// See a_magic_code_works_after_a_reload.md. The page's part, the reload and
// the other tab, is tests/playwright/magic-code-after-reload.spec.js and
// tests/playwright/magic-code-in-another-tab.spec.js; this is the server's.
describe('A magic code works after a reload | stories', function () {

    it('the laptop is told it asked for none; the phone, reloaded, signs in', async function () {
        await this.add_user({email: 'bea@authwall.test'});
        await this.http_post_json('/auth/magic-link/request', {email: 'bea@authwall.test'});
        await this.wait_for_emails(1);
        const {code} = this.sent_emails[0].placeholders;
        const phone_cookies = this.client.cookies;

        this.client.cookies = new Map();
        await this.http_post_json('/auth/magic-link/confirm', {code});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            authenticated: false,
            error: 'This browser asked for no code. Ask for one here.',
        });
        assert.partialDeepStrictEqual(await db('magic_links').where({email_normalized: 'bea@authwall.test'}), [{attempts: 0, used_at: null}]);

        // The reloaded page knows no address: it sends the code alone.
        this.client.cookies = phone_cookies;
        await this.http_post_json('/auth/magic-link/confirm', {code});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});
    });

});

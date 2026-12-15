const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// A browser gives up after 20 redirects.
const BROWSER_REDIRECTS = 20;

// See refused_session_reaches_the_sign_in_page.md.
describe('Refused session reaches the sign-in page | stories', function () {

    // A config change stands for the restart: the rules are read at startup.
    function restart_with_denied_emails(denied_emails) {
        config.access.denied_emails = denied_emails;
    }

    // The way a browser takes from a url, following each redirect:
    // [status, url] of every answer, up to the first that sends it nowhere
    // further, or up to the browser's limit.
    async function browse(ctx, url) {
        let next = url;

        const out = [];
        while (next && (out.length < BROWSER_REDIRECTS)) {
            const res = await ctx.client.get_json_no_redirects(next);
            out.push([res.status, next]);
            next = res.headers.location;
        }
        return out;
    }

    it('Ann, refused since the restart, reloads a page, lands on the sign-in page, which names the reason, and signs in there with her other account', async function () {
        await this.sign_in({email: 'ann@corp.test', password: 'anns-pass-123'});
        await this.add_user({email: 'ann@home.test', password: 'home-pass-123'});
        restart_with_denied_emails(['ann@corp.test']);

        assert.deepStrictEqual(await browse(this, '/private?page=2'), [
            [302, '/private?page=2'],
            [200, '/auth/sign-in?return=%2Fprivate%3Fpage%3D2'],
        ]);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email is not allowed'});

        const page = await this.http_post_json(urlmod('/auth/sign-in', {return: '/private?page=2'}), {username: 'ann@home.test', password: 'home-pass-123'});
        assert.strictEqual(page.url, '/private?page=2');
        const status = await this.http_get_json('/auth/status');
        assert.deepStrictEqual([status.authenticated, status.providers.map(v => v.value)], [true, ['ann@home.test']]);
    });

    it('behind a gateway, the sign-in page the sidecar names opens', async function () {
        await this.sign_in({email: 'ann@corp.test', password: 'anns-pass-123'});
        restart_with_denied_emails(['ann@corp.test']);

        const cookie = Array.from(this.client.cookies.values()).join('; ');
        const check = await axios.get('/auth/sidecar', {baseURL: config.public_url, headers: {cookie, 'x-original-uri': '/private?page=2'}, validateStatus: () => true});
        assert.deepStrictEqual([check.status, check.headers['x-auth-redirect']], [401, '/auth/sign-in?return=%2Fprivate%3Fpage%3D2']);
        assert.deepStrictEqual(await browse(this, check.headers['x-auth-redirect']), [
            [200, '/auth/sign-in?return=%2Fprivate%3Fpage%3D2'],
        ]);
    });

});

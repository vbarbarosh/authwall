const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// See sign_in_by_mail_or_provider_comes_back_to_the_app_it_began_on.md.
describe('Sign-in by mail or a provider comes back to the app it began on | stories', function () {

    beforeEach(function () {
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.client_secret = 'mocha_google_client_secret';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
    });

    // One Authwall for apps.mydomain.test, its public URL, and the apps
    // beside it, one sign-in for them all, as the recipe "Several apps, one
    // sign-in" sets it up. Set once the test runs: the test's own server
    // sets the public URL then.
    function domains_set_up(ctx) {
        ctx.client_base_url = config.public_url;
        config.public_url = 'http://apps.mydomain.test';
        config.cookie.domain = 'mydomain.test';
    }

    // As a browser asks one Authwall for each of the recipe's domains: the
    // host it names, and the cookies it holds.
    async function request_on_host(ctx, cookies, host, method, url, data = undefined) {
        const res = await axios({
            method,
            url,
            data,
            baseURL: ctx.client_base_url,
            headers: {Host: host, Cookie: Array.from(cookies.values()).join('; ')},
            maxRedirects: 0,
            validateStatus: () => true,
        });
        for (const line of res.headers['set-cookie'] ?? []) {
            const [pair] = line.split(';');
            cookies.set(pair.split('=')[0], pair);
        }
        return res;
    }

    async function post_on_host(ctx, cookies, host, url, data) {
        const status = await request_on_host(ctx, cookies, host, 'get', '/auth/status');
        return request_on_host(ctx, cookies, host, 'post', url, {...data, _csrf: status.data.csrf_token});
    }

    // Ann asks for a sign-in link on a host, and opens it on her phone; the
    // link, and where it lands her.
    async function sign_in_with_mailed_link(ctx, host, return_url) {
        await post_on_host(ctx, ctx.client.cookies, host, urlmod('/auth/magic-link/request', {return: return_url}), {email: 'ann@mydomain.test'});
        const link = new URL(ctx.sent_emails.at(-1).placeholders.link);
        const phone = new Map();
        const opened = await post_on_host(ctx, phone, link.host, urlmod(`${link.pathname}/open`, {return: link.searchParams.get('return')}), {token: link.searchParams.get('token')});
        assert.strictEqual(opened.status, 302);
        const status = await request_on_host(ctx, phone, 'notes.mydomain.test', 'get', '/auth/status');
        assert.strictEqual(status.data.authenticated, true);
        return {link, landing: opened.headers.location};
    }

    // Bea starts a Google sign-in on a host; Google sends her back to the
    // public URL's callback.
    async function sign_in_via_google(ctx, host, return_url) {
        nock('https://oauth2.googleapis.com')
            .post('/token')
            .reply(200, {access_token: 'fake-token'});
        nock('https://www.googleapis.com')
            .get('/oauth2/v3/userinfo')
            .reply(200, {sub: 'google-bea', name: 'Bea', picture: null, email: 'bea@mydomain.test', email_verified: true});
        const started = await request_on_host(ctx, ctx.client.cookies, host, 'get', urlmod('/auth/google', {return: return_url}));
        assert.strictEqual(started.status, 302);
        const {oauth_state} = await ctx.client.get_session();
        const callback = await request_on_host(ctx, ctx.client.cookies, 'apps.mydomain.test', 'get', urlmod('/auth/google/callback', {state: oauth_state, code: 'fake_code'}));
        assert.strictEqual(callback.status, 302);
        return callback.headers.location;
    }

    it('lands the mailed link asked for on the notes app on its page there', async function () {
        domains_set_up(this);
        await this.add_user({email: 'ann@mydomain.test'});
        const {link, landing} = await sign_in_with_mailed_link(this, 'notes.mydomain.test', '/page?a=1');
        assert.strictEqual(link.host, 'apps.mydomain.test');
        assert.strictEqual(link.searchParams.get('return'), 'http://notes.mydomain.test/page?a=1');
        assert.strictEqual(landing, 'http://notes.mydomain.test/page?a=1');
    });

    it('keeps the port the browser used', async function () {
        domains_set_up(this);
        await this.add_user({email: 'ann@mydomain.test'});
        const {landing} = await sign_in_with_mailed_link(this, 'notes.mydomain.test:3000', '/page');
        assert.strictEqual(landing, 'http://notes.mydomain.test:3000/page');
    });

    it('lands a Google sign-in begun on the notes app on its page there', async function () {
        domains_set_up(this);
        assert.strictEqual(await sign_in_via_google(this, 'notes.mydomain.test', '/reports'), 'http://notes.mydomain.test/reports');
    });

    it('lands a sign-in begun on the public URL\'s own app on its path, as before', async function () {
        domains_set_up(this);
        await this.add_user({email: 'ann@mydomain.test'});
        const {landing} = await sign_in_with_mailed_link(this, 'apps.mydomain.test', '/page');
        assert.strictEqual(landing, '/page');
        assert.strictEqual(await sign_in_via_google(this, 'apps.mydomain.test', '/reports'), '/reports');
    });

    it('keeps a path asked on a host outside the cookie domain on the public URL\'s host', async function () {
        domains_set_up(this);
        await this.add_user({email: 'ann@mydomain.test'});
        const {link, landing} = await sign_in_with_mailed_link(this, 'evil.test', '/page');
        assert.strictEqual(link.searchParams.get('return'), '/page');
        assert.strictEqual(landing, '/page');
        assert.strictEqual(await sign_in_via_google(this, 'mydomain.test.evil.test', '/reports'), '/reports');
    });

    it('mails no return to a site outside the cookie domain, and Google lands such a return on /', async function () {
        domains_set_up(this);
        await this.add_user({email: 'ann@mydomain.test'});
        const {link, landing} = await sign_in_with_mailed_link(this, 'notes.mydomain.test', 'http://mydomain.test.evil.test/x');
        assert.strictEqual(link.searchParams.get('return'), null);
        assert.strictEqual(landing, '/');
        assert.strictEqual(await sign_in_via_google(this, 'notes.mydomain.test', 'https://notes.mydomain.test/x'), '/');
    });

    it('keeps the path without a cookie domain, as before', async function () {
        domains_set_up(this);
        config.cookie.domain = null;
        await this.add_user({email: 'ann@mydomain.test'});
        const {link} = await sign_in_with_mailed_link(this, 'notes.mydomain.test', '/page');
        assert.strictEqual(link.searchParams.get('return'), '/page');
        assert.strictEqual(await sign_in_via_google(this, 'notes.mydomain.test', '/reports'), '/reports');
    });

    it('lets the sign-in form through to the hosts under the cookie domain', async function () {
        domains_set_up(this);
        const page = await request_on_host(this, new Map(), 'notes.mydomain.test', 'get', '/auth/sign-in');
        assert.match(page.headers['content-security-policy'], /(^|; )form-action 'self' http:\/\/\*\.apps\.mydomain\.test:\* http:\/\/mydomain\.test:\* http:\/\/\*\.mydomain\.test:\*(;|$)/);
    });

});

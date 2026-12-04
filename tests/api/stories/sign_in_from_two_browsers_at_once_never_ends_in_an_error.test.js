const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// See sign_in_from_two_browsers_at_once_never_ends_in_an_error.md.
// [concurrent] gives each request its own pooled connection, as in
// production (mocha.api.js).
describe('Sign-in from two browsers at once never ends in an error | stories', function () {

    beforeEach(function () {
        config.flows.google.enabled = true;
        config.flows.google.client_id = 'mocha_google_client_id';
        config.flows.google.redirect_url = 'mocha_google_redirect_url';
    });

    it('signs both of Ann\'s browsers in to the one account a first Google sign-in makes [concurrent]', async function () {
        google_answers_mock({sub: 'ann-google', email: 'ann@authwall.test'}, 2);
        const statuses = await requests_send_at_once(this, await sign_ins_start(this, 2));
        const users = await db('users');
        assert.strictEqual(users.length, 1);
        assert.deepStrictEqual(statuses.map(v => [v.authenticated, v.user_uid, v.error]), [[true, users[0].uid, null], [true, users[0].uid, null]]);
        assert_no_failed_insert(this);
    });

    it('connects Ann\'s Google from her laptop and her phone at once, both on her profile [concurrent]', async function () {
        google_answers_mock({sub: 'the-google', email: 'g@authwall.test'}, 2);
        await this.add_user({username: 'ann', password: 'anns-pass'});
        const statuses = await requests_send_at_once(this, await connects_start(this, ['ann', 'ann'], 'the-google'));
        assert.deepStrictEqual(statuses.map(v => v.error ?? null), [null, null]);
        assert_no_failed_insert(this);
    });

    it('tells whichever of Ann and Bob connects one Google second that it is the other\'s [concurrent]', async function () {
        google_answers_mock({sub: 'the-google', email: 'g@authwall.test'}, 2);
        await this.add_user({username: 'ann', password: 'anns-pass'});
        await this.add_user({username: 'bob', password: 'bobs-pass'});
        const statuses = await requests_send_at_once(this, await connects_start(this, ['ann', 'bob'], 'the-google'));
        assert.deepStrictEqual(statuses.map(v => v.error ?? null).sort(), ['Google account already linked to another user', null].sort());
        assert_no_failed_insert(this);
    });

    // Both Google accounts vouch for Ann's primary address: no confirmation
    // is asked, whichever comes back to which browser.
    it('tells Ann in words that she connected another Google at the same moment [concurrent]', async function () {
        await this.add_user({username: 'ann', password: 'anns-pass', email: 'ann@authwall.test'});
        google_answers_mock({sub: 'ann-work', email: 'ann@authwall.test'}, 1);
        google_answers_mock({sub: 'ann-home', email: 'ann@authwall.test'}, 1);
        const statuses = await requests_send_at_once(this, await connects_start(this, ['ann', 'ann'], 'ann-work'));
        assert.deepStrictEqual(statuses.map(v => v.error ?? null).sort(), ['A Google account is already connected; disconnect it first', null].sort());
        assert_no_failed_insert(this);
    });

    it('signs both of Nina\'s browsers in to the one account two sign-in links to a new address make [concurrent]', async function () {
        const browsers = [];
        for (let i = 0; i < 2; i++) {
            this.client.cookies = new Map();
            const {csrf_token} = await this.client.get_json('/auth/status');
            await this.client.post_json_no_redirects('/auth/magic-link/request', {email: 'nina@authwall.test', _csrf: csrf_token});
            // Past the minute one address waits between two links.
            await db('magic_links').update({created_at: new Date(Date.now() - 120000)});
            const {code} = this.sent_emails.at(-1).placeholders;
            const status = await this.client.get_json('/auth/status');
            browsers.push({cookies: this.client.cookies, post: ['/auth/magic-link/confirm', {email: 'nina@authwall.test', code, _csrf: status.csrf_token}]});
        }
        const statuses = await requests_send_at_once(this, browsers);
        const users = await db('users');
        assert.strictEqual(users.length, 1);
        assert.deepStrictEqual(statuses.map(v => [v.authenticated, v.user_uid, v.error]), [[true, users[0].uid, null], [true, users[0].uid, null]]);
        assert_no_failed_insert(this);
    });

});

// Google's answers to `times` callbacks: the token, then the person.
function google_answers_mock({sub, email}, times)
{
    nock('https://oauth2.googleapis.com').post('/token').times(times).reply(200, {access_token: 'fake-token'});
    nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').times(times)
        .reply(200, {sub, name: 'Ann', picture: null, email, email_verified: true});
}

// Browsers of their own, each sent to Google to sign in.
async function sign_ins_start(ctx, count)
{
    const out = [];
    for (let i = 0; i < count; i++) {
        ctx.client.cookies = new Map();
        out.push(await google_start(ctx, '/auth/google'));
    }
    return out;
}

// Each person signed in on a browser of their own, confirmed for connecting
// the Google `sub` (as the profile asks), and sent to Google to connect it.
async function connects_start(ctx, usernames, sub)
{
    const out = [];
    for (const username of usernames) {
        ctx.client.cookies = new Map();
        await ctx.http_post_json('/auth/sign-in', {username, password: `${username}s-pass`});
        await ctx.mark_confirmed({reason: 'provider_connect', provider: 'oauth_google', subject: sub});
        out.push(await google_start(ctx, '/auth/google?connect=1'));
    }
    return out;
}

// The browser of ctx.client sent to Google from `path`, to come back to its
// callback.
async function google_start(ctx, path)
{
    await ctx.client.get_json_no_redirects(path);
    const {oauth_state} = await ctx.client.get_session();
    return {cookies: ctx.client.cookies, get: urlmod('/auth/google/callback', {code: 'fake_code', state: oauth_state})};
}

// Sends each browser's request (a GET `get`, or a POST of `post`'s url and
// data) at the same instant: every pooled connection
// is held until all of them wait for one, then they run side by side.
// Returns what /auth/status then says to each.
async function requests_send_at_once(ctx, browsers)
{
    const connections = [];
    for (let i = 0; i < db.client.pool.max; i++) {
        connections.push(await db.client.acquireConnection());
    }
    const requests = [];
    try {
        for (const browser of browsers) {
            ctx.client.cookies = browser.cookies;
            requests.push(browser.post ? ctx.client.post_json_no_redirects(...browser.post) : ctx.client.get_json_no_redirects(browser.get));
        }
        await pending_acquires_wait(browsers.length);
    }
    finally {
        for (const connection of connections) {
            db.client.releaseConnection(connection);
        }
    }
    await Promise.all(requests);

    const out = [];
    for (const browser of browsers) {
        ctx.client.cookies = browser.cookies;
        out.push(await ctx.client.get_json('/auth/status'));
    }
    return out;
}

async function pending_acquires_wait(count)
{
    const deadline = Date.now() + 2000;
    while (db.client.pool.numPendingAcquires() < count) {
        if (Date.now() >= deadline) {
            throw new Error(`Timed out waiting for ${count} requests to wait for a connection`);
        }
        await new Promise(v => setTimeout(v, 1));
    }
}

// No insert that lost the race reached the error handler, nor Sentry.
function assert_no_failed_insert(ctx)
{
    const failed = ctx.written_logs.filter(v => v.includes('[error_handler]') && v.includes('insert into'));
    assert.deepStrictEqual(failed, []);
}

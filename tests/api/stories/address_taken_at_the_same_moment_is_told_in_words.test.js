const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const create_email_verify_token = require('../../../src/helpers/create_email_verify_token');
const db = require('../../../db');

// See address_taken_at_the_same_moment_is_told_in_words.md.
// [concurrent] gives each request its own pooled connection, as in
// production (mocha.api.js).
describe('Address taken at the same moment is told in words | stories', function () {

    it('adds Ann\'s address once, and tells her other browser it is connected [concurrent]', async function () {
        await this.add_user({username: 'ann', password: 'anns-pass'});
        const browsers = [await add_start(this, 'ann', 'ann@authwall.test'), await add_start(this, 'ann', 'ann@authwall.test')];
        const errors = await requests_send_at_once(this, browsers);
        assert.deepStrictEqual(errors.sort(), ['Email already connected', null].sort());
        assert_no_failed_insert(this);
    });

    it('adds one of the two addresses Ann typed, and tells the other browser one is connected [concurrent]', async function () {
        await this.add_user({username: 'ann', password: 'anns-pass'});
        const browsers = [await add_start(this, 'ann', 'ann@authwall.test'), await add_start(this, 'ann', 'ann-work@authwall.test')];
        const errors = await requests_send_at_once(this, browsers);
        assert.deepStrictEqual(errors.sort(), ['Email already connected', null].sort());
        assert.strictEqual((await account_emails()).length, 1);
    });

    it('puts one of Dana\'s two right addresses in place of the typo that holds her, and tells the other browser one is connected [concurrent]', async function () {
        config.confirm_email.required = true;
        await this.add_user({username: 'dana', email: 'dana@exmaple.test', password: 'danas-pass', verified: false});
        const browsers = [await add_start(this, 'dana', 'dana@example.test'), await add_start(this, 'dana', 'dana-work@example.test')];
        const errors = await requests_send_at_once(this, browsers);
        assert.deepStrictEqual(errors.sort(), ['Email already connected', null].sort());
        const emails = await account_emails();
        assert.strictEqual(emails.length, 1);
        assert.notStrictEqual(emails[0], 'dana@exmaple.test');
        // The one mailed is the one that stayed, its link still open.
        assert.deepStrictEqual(await db('email_verify_tokens').whereNull('used_at').pluck('email_normalized'), emails);
    });

    it('leaves Dana one address when its letter is opened as she replaces it [concurrent]', async function () {
        config.confirm_email.required = true;
        const {user_id} = await this.add_user({username: 'dana', email: 'dana@exmaple.test', password: 'danas-pass', verified: false});
        const {token} = await create_email_verify_token(user_id, 'dana@exmaple.test');
        const replacing = await add_start(this, 'dana', 'dana@example.test');
        const opening = await add_start(this, 'dana', null);
        opening.post = [`${config.pages.email_verify_confirm}/open`, {token, _csrf: opening.post[1]._csrf}];
        const errors = await requests_send_at_once(this, [replacing, opening]);

        const idents = await db('user_identities').where({type: const_user_identity.email});
        assert.strictEqual(idents.length, 1);
        if (idents[0].verified_at) {
            assert.strictEqual(idents[0].value, 'dana@exmaple.test');
            assert.deepStrictEqual(errors, ['Email already connected', null]);
        }
        else {
            assert.strictEqual(idents[0].value, 'dana@example.test');
            assert.deepStrictEqual(errors, [null, 'Invalid or expired verification link']);
        }
    });

    it('gives the address to Ann or to Bob, and tells the other it is registered [concurrent]', async function () {
        await this.add_user({username: 'ann', password: 'anns-pass'});
        await this.add_user({username: 'bob', password: 'bobs-pass'});
        const browsers = [await add_start(this, 'ann', 'shared@authwall.test'), await add_start(this, 'bob', 'shared@authwall.test')];
        const errors = await requests_send_at_once(this, browsers);
        assert.deepStrictEqual(errors.sort(), ['Email already registered', null].sort());
        assert_no_failed_insert(this);
    });

    it('changes Ann\'s or Bob\'s address to the one both confirmed, and tells the other it is used [concurrent]', async function () {
        const browsers = [await change_start(this, 'ann', 'shared@authwall.test'), await change_start(this, 'bob', 'shared@authwall.test')];
        const errors = await requests_send_at_once(this, browsers);
        assert.deepStrictEqual(errors.sort(), ['An account already uses this address', null].sort());
        assert_no_failed_insert(this);
    });

    it('changes Ann\'s address once, and tells her other browser the link is spent [concurrent]', async function () {
        const browser = await change_start(this, 'ann', 'ann-new@authwall.test');
        const errors = await requests_send_at_once(this, [browser, browser]);
        assert.deepStrictEqual(errors.sort(), ['Invalid or expired email change link', null].sort());
        assert_no_failed_insert(this);
    });

});

function account_emails()
{
    return db('user_identities').where({type: const_user_identity.email}).pluck('value');
}

// The person signed in on a browser of their own, confirmed it is them, and
// about to add `email` on the profile.
async function add_start(ctx, username, email)
{
    ctx.client.cookies = new Map();
    await ctx.http_post_json('/auth/sign-in', {username, password: `${username}s-pass`});
    await ctx.mark_confirmed({reason: 'email_add', email});
    const {csrf_token} = await ctx.client.get_json('/auth/status');
    return {cookies: ctx.client.cookies, post: ['/auth/email/add', {email, _csrf: csrf_token}]};
}

// The person's address changing to `email`: asked, approved from the old
// address, and its confirm link open in a browser of their own, about to be
// confirmed.
async function change_start(ctx, username, email)
{
    ctx.client.cookies = new Map();
    await ctx.add_user({email: `${username}@authwall.test`, password: `${username}s-pass`});
    // Past the minute one address waits between two change requests.
    await db('email_change_tokens').update({created_at: new Date(Date.now() - 120000)});
    await ctx.http_post_json('/auth/sign-in', {username: `${username}@authwall.test`, password: `${username}s-pass`});
    await ctx.http_post_json('/auth/email-change/request', {email});
    await ctx.approve_email_change();
    const {pathname, searchParams} = new URL(ctx.sent_emails.findLast(v => v.to === email).placeholders.confirm_link, config.public_url);
    await ctx.client.get_json(`${pathname}/open?${searchParams}`);
    const {csrf_token} = await ctx.client.get_session();
    return {cookies: ctx.client.cookies, post: [`${pathname}/open`, {token: searchParams.get('token'), _csrf: csrf_token}]};
}

// Sends each browser's POST at the same instant: every pooled connection is
// held until all of them wait for one, then they run side by side. Returns
// the error /auth/status then shows to each, null for none.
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
            requests.push(ctx.client.post_json_no_redirects(...browser.post));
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
        out.push((await ctx.client.get_json('/auth/status')).error ?? null);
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

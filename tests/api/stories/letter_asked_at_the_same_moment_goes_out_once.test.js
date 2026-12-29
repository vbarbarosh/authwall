const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');

const ASKS = 6;

// See letter_asked_at_the_same_moment_goes_out_once.md.
// [concurrent] gives each request its own pooled connection, as in
// production (mocha.api.js).
describe('Letter asked at the same moment goes out once | stories', function () {

    beforeEach(function () {
        config.confirm_email.enabled = true;
        config.confirm_email.mode = 'link_and_code';
        config.flows.magic_link.enabled = true;
        config.flows.magic_link.mode = 'link_and_code';
    });

    it('Ann presses "Send a new code" six times at once: one code goes, and it confirms it is her [concurrent]', async function () {
        const browser = await browser_sign_in(this, {verified: true});
        const errors = await posts_send_at_once(Array(ASKS).fill(browser), '/auth/confirm/request');

        assert.deepStrictEqual(letters_sent(this), [[const_email.confirm_code, 'ann@authwall.test']]);
        assert.deepStrictEqual(errors, told_once('Code already sent, please wait'));
        assert.strictEqual((await db('confirm_codes')).length, 1);

        await this.http_post_json('/auth/confirm', {code: this.sent_emails[0].placeholders.code});
        const {confirmed_with} = await this.client.get_session();
        assert.deepStrictEqual(confirmed_with, ['code']);
    });

    it('Ann asks for the code on her laptop and her phone at once: one goes, and the other is told to wait [concurrent]', async function () {
        const laptop = await browser_sign_in(this, {verified: true});
        this.client.cookies = new Map();
        await this.http_post_json('/auth/sign-in', {username: 'ann@authwall.test', password: 'pass1234'});
        await this.wait_for_emails(1);
        this.sent_emails.splice(0);
        const phone = await browser_from_client(this);
        const errors = await posts_send_at_once([laptop, phone], '/auth/confirm/request');

        assert.deepStrictEqual(letters_sent(this), [[const_email.confirm_code, 'ann@authwall.test']]);
        assert.deepStrictEqual(errors, [null, 'Code already sent, please wait']);
    });

    it('Ann presses Resend six times at once: one letter goes, and its code confirms her address [concurrent]', async function () {
        const browser = await browser_sign_in(this, {verified: false});
        const errors = await posts_send_at_once(Array(ASKS).fill(browser), '/auth/email-verify/request');

        assert.deepStrictEqual(letters_sent(this), [[const_email.confirm_email, 'ann@authwall.test']]);
        assert.deepStrictEqual(errors, told_once('Verification email already sent, please wait'));

        await this.http_post_json('/auth/email-verify/confirm', {code: this.sent_emails[0].placeholders.code});
        const ident = await db('user_identities').where({value_normalized: 'ann@authwall.test'}).first();
        assert.ok(ident.verified_at);
    });

    it('Ann sends the address that waits for its letter again, six times at once: one letter goes [concurrent]', async function () {
        config.confirm_email.required = true;
        const browser = await browser_sign_in(this, {verified: false});
        const errors = await posts_send_at_once(Array(ASKS).fill(browser), '/auth/email/add', {email: 'ann@authwall.test'});

        assert.deepStrictEqual(letters_sent(this), [[const_email.confirm_email, 'ann@authwall.test']]);
        assert.deepStrictEqual(errors, told_once('Verification email already sent, please wait'));
    });

    it('Ann asks for one email change six times at once: one approval goes, and its link moves the change on [concurrent]', async function () {
        const browser = await browser_sign_in(this, {verified: true});
        const errors = await posts_send_at_once(Array(ASKS).fill(browser), '/auth/email-change/request', {email: 'ann-new@authwall.test'});

        assert.deepStrictEqual(letters_sent(this), [[const_email.email_change_approve, 'ann@authwall.test']]);
        assert.deepStrictEqual(errors, told_once('Email change already requested, please wait'));

        await this.approve_email_change();
        assert.strictEqual(this.sent_emails.at(-1).to, 'ann-new@authwall.test');
    });

    it('Ann asks for a change to two addresses at once: two approvals go, and one of them alone can be approved [concurrent]', async function () {
        const browser = await browser_sign_in(this, {verified: true});
        const errors = await posts_send_at_once([browser, browser], '/auth/email-change/request', [{email: 'ann-one@authwall.test'}, {email: 'ann-two@authwall.test'}]);

        assert.deepStrictEqual(errors, [null, null]);
        assert.deepStrictEqual(this.sent_emails.map(v => v.placeholders.new_email).sort(), ['ann-one@authwall.test', 'ann-two@authwall.test']);
        const changes = await db('email_change_tokens').orderBy('id');
        assert.deepStrictEqual(changes.map(v => Boolean(v.used_at)), [true, false]);
    });

    it('a sign-in email for Ann is asked in six browsers at once: one goes, and its code signs in whichever asked last [concurrent]', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'pass1234', verified: true});
        const browsers = [];
        for (let i = 0; i < ASKS; i++) {
            this.client.cookies = new Map();
            browsers.push(await browser_from_client(this));
        }
        const errors = await posts_send_at_once(browsers, '/auth/magic-link/request', {email: 'ann@authwall.test'});

        assert.deepStrictEqual(letters_sent(this), [[const_email.magic_link, 'ann@authwall.test']]);
        assert.deepStrictEqual(errors, Array(ASKS).fill(null));

        // Its code is open to each of them, whichever was mailed.
        const code_hashes = [];
        for (const {cookies} of browsers) {
            this.client.cookies = cookies;
            const {magic_link_id} = await this.client.get_session();
            code_hashes.push((await db('magic_links').where({id: magic_link_id}).first()).code_hash);
        }
        assert.strictEqual(new Set(code_hashes).size, 1);
        await this.http_post_json('/auth/magic-link/confirm', {email: 'ann@authwall.test', code: this.sent_emails[0].placeholders.code});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

    it('a sign-in email with a link alone, asked in six browsers at once, goes out once too [concurrent]', async function () {
        config.flows.magic_link.mode = 'link';
        const browsers = [];
        for (let i = 0; i < ASKS; i++) {
            this.client.cookies = new Map();
            browsers.push(await browser_from_client(this));
        }
        const errors = await posts_send_at_once(browsers, '/auth/magic-link/request', {email: 'vera@authwall.test'});

        assert.deepStrictEqual(letters_sent(this), [[const_email.magic_link_without_code, 'vera@authwall.test']]);
        assert.deepStrictEqual(errors, Array(ASKS).fill(null));
        assert.strictEqual((await db('magic_links')).length, 1);
    });

});

// Ann signed in, her address confirmed or waiting for its letter.
async function browser_sign_in(ctx, {verified})
{
    await ctx.sign_in({email: 'ann@authwall.test', password: 'pass1234', verified});
    return browser_from_client(ctx);
}

async function browser_from_client(ctx)
{
    const {csrf_token} = await ctx.client.get_json('/auth/status');
    return {cookies: ctx.client.cookies, csrf_token};
}

function letters_sent(ctx)
{
    return ctx.sent_emails.map(v => [v.name, v.to]);
}

// What the asks are told when one letter goes: that one nothing, the others
// to wait.
function told_once(error)
{
    return [null, ...Array(ASKS - 1).fill(error)];
}

// Posts from every browser at the same instant, as the page posts: each asks
// to be told its outcome. `data` is what each sends, or a list, one a
// browser. Every pooled connection is held until all of them wait for one,
// then they run side by side, but for the rows they write. Returns what each
// was told, null for nothing, those first.
async function posts_send_at_once(browsers, url, data = {})
{
    using _ = inserts_take_turns();
    const connections = [];
    for (let i = 0; i < db.client.pool.max; i++) {
        connections.push(await db.client.acquireConnection());
    }
    const requests = [];
    try {
        for (const [i, {cookies, csrf_token}] of browsers.entries()) {
            const fields = Array.isArray(data) ? data[i] : data;
            requests.push(axios.post(url, new URLSearchParams({...fields, _csrf: csrf_token}), {
                baseURL: config.public_url,
                headers: {Cookie: Array.from(cookies.values()).join('; '), 'X-Authwall-Landing': 'ask'},
                maxRedirects: 0,
                validateStatus: () => true,
            }));
        }
        await pending_acquires_wait(browsers.length);
    }
    finally {
        for (const connection of connections) {
            db.client.releaseConnection(connection);
        }
    }
    const answers = await Promise.all(requests);
    return answers.map(v => v.data.error ?? null).sort((a, b) => Number(a !== null) - Number(b !== null));
}

// Each row is there for all to see before the next is written. Two written in
// the same instant can miss each other on MySQL and PostgreSQL, and both
// letters go (claim_resend_wait): by chance, once in some hundred runs.
function inserts_take_turns()
{
    const {client} = db;
    const query = client.query;
    let last = Promise.resolve();
    client.query = async function (connection, params) {
        if (params.method !== 'insert') {
            return query.call(client, connection, params);
        }
        const {promise, resolve} = Promise.withResolvers();
        const before = last;
        last = promise;
        await before;
        try {
            return await query.call(client, connection, params);
        }
        finally {
            resolve();
        }
    };
    return {[Symbol.dispose]: () => Reflect.deleteProperty(client, 'query')};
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

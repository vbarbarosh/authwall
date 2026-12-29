const assert = require('assert');
const browser_mark_cookie_name = require('../../../src/helpers/browser_mark_cookie_name');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const users_remove = require('../../../src/helpers/models/users_remove');
const wait_for_email = require('../../wait_for_email');

const TOO_MANY = 'Too many requests, please try again later';
const TOO_MANY_CODES = 'Too many attempts, please try again later';
const WRONG = 'Invalid username or password';

// See browser_that_signed_in_before_keeps_signing_in.md.
describe('Browser that signed in before keeps signing in | stories', function () {

    beforeEach(function () {
        config.flows.password.min_password_length = 4;
    });

    it('lets Ann\'s laptop sign in while Mallory\'s thousand addresses are stopped at ten, signed out or not', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});
        const laptop = await browser_open('192.0.2.1');
        assert.deepStrictEqual(await sign_in(laptop, 'ann@corp.test', 'anns-pass-123'), {error: null, authenticated: true});
        await browser_post(laptop, '/auth/sign-out', {});
        assert.strictEqual((await browser_get_json(laptop, '/auth/status')).authenticated, false);

        assert.deepStrictEqual(await mallory_guess_eleven('ann@corp.test'), [...Array(10).fill(WRONG), TOO_MANY]);
        assert.deepStrictEqual(await sign_in(laptop, 'ann@corp.test', 'anns-pass-12'), {error: WRONG, authenticated: false});
        assert.deepStrictEqual(await sign_in(laptop, 'ann@corp.test', 'anns-pass-123'), {error: null, authenticated: true});
        // Her mistype counted with his ten; her sign-in gave its try back.
        assert.strictEqual((await db('password_tries')).length, 11);

        const {uid} = await db('users').first('uid');
        const [mark] = await db('browser_marks');
        assert.ok(this.written_logs.some(v => v.includes(`[password_try_spared] user_uid=${uid} mark_uid=${mark.uid} ip=192.0.2.1`)));
    });

    it('makes Ann\'s new phone wait out the hour, or sign in with a mailed link', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});
        await mallory_guess_eleven('ann@corp.test');

        const phone = await browser_open('198.51.100.200');
        assert.deepStrictEqual(await sign_in(phone, 'ann@corp.test', 'anns-pass-123'), {error: TOO_MANY, authenticated: false});
        await browser_post(phone, '/auth/magic-link/request', {email: 'ann@corp.test'});
        await this.wait_for_emails(1);
        await browser_open_link(phone, this.sent_emails.at(-1).placeholders.link);
        assert.strictEqual((await browser_get_json(phone, '/auth/status')).authenticated, true);

        // Signed in by the link, the phone is one of hers from now on.
        await browser_post(phone, '/auth/sign-out', {});
        assert.deepStrictEqual(await sign_in(phone, 'ann@corp.test', 'anns-pass-123'), {error: null, authenticated: true});

        const tablet = await browser_open('198.51.100.201');
        assert.strictEqual((await sign_in(tablet, 'ann@corp.test', 'anns-pass-123')).error, TOO_MANY);
        await db('password_tries').update({created_at: new Date(Date.now() - 61*60*1000)});
        assert.deepStrictEqual(await sign_in(tablet, 'ann@corp.test', 'anns-pass-123'), {error: null, authenticated: true});
    });

    it('lets no wrong password in with a copied mark, and spares no other account\'s name', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});
        await this.add_user({email: 'mallory@corp.test', password: 'mallorys-pass'});
        const laptop = await browser_open('192.0.2.1');
        await sign_in(laptop, 'ann@corp.test', 'anns-pass-123');
        await mallory_guess_eleven('ann@corp.test');

        const copy = await browser_open('203.0.113.50');
        copy.cookie_by_name.set(browser_mark_cookie_name(), laptop.cookie_by_name.get(browser_mark_cookie_name()));
        assert.deepStrictEqual(await sign_in(copy, 'ann@corp.test', 'not-her-password'), {error: WRONG, authenticated: false});

        const mallory = await browser_open('203.0.113.51');
        assert.deepStrictEqual(await sign_in(mallory, 'mallory@corp.test', 'mallorys-pass'), {error: null, authenticated: true});
        await browser_post(mallory, '/auth/sign-out', {});
        assert.deepStrictEqual(await sign_in(mallory, 'ann@corp.test', 'anns-pass-123'), {error: TOO_MANY, authenticated: false});
    });

    it('spares the laptop no more once Ann resets her password from her phone', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});
        const laptop = await browser_open('192.0.2.1');
        await sign_in(laptop, 'ann@corp.test', 'anns-pass-123');
        const phone = await browser_open('192.0.2.2');
        await sign_in(phone, 'ann@corp.test', 'anns-pass-123');
        await browser_post(phone, '/auth/sign-out', {});

        await browser_post(phone, '/auth/password-reset/request', {email: 'ann@corp.test'});
        const {token} = (await wait_for_email(this.sent_emails, const_email.password_reset)).placeholders;
        await browser_post(phone, '/auth/password-reset/confirm', {token, password: 'anns-new-pass', password_confirm: 'anns-new-pass'});
        assert.strictEqual((await browser_get_json(phone, '/auth/status')).error, null);

        await mallory_guess_eleven('ann@corp.test');
        assert.deepStrictEqual(await sign_in(laptop, 'ann@corp.test', 'anns-new-pass'), {error: TOO_MANY, authenticated: false});
        assert.deepStrictEqual(await sign_in(phone, 'ann@corp.test', 'anns-new-pass'), {error: null, authenticated: true});
    });

    it('keeps the mark of the laptop that changes the password, and ends the phone\'s', async function () {
        await this.add_user({username: 'ann', email: 'ann@corp.test', password: 'anns-pass-123'});
        const phone = await browser_open('192.0.2.2');
        await sign_in(phone, 'ann', 'anns-pass-123');
        const laptop = await browser_open('192.0.2.1');
        await sign_in(laptop, 'ann', 'anns-pass-123');
        await browser_post(laptop, '/auth/change-password', {current_password: 'anns-pass-123', password: 'anns-new-pass', password_confirm: 'anns-new-pass'});
        assert.strictEqual((await browser_get_json(laptop, '/auth/status')).error, null);

        await mallory_guess_eleven('ann');
        assert.deepStrictEqual(await sign_in(phone, 'ann', 'anns-new-pass'), {error: TOO_MANY, authenticated: false});
        await browser_post(laptop, '/auth/sign-out', {});
        assert.deepStrictEqual(await sign_in(laptop, 'ann', 'anns-new-pass'), {error: null, authenticated: true});
    });

    it('lets Ann\'s laptop sign in with a code while Mallory\'s wrong codes spent the address\'s budget', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});
        const laptop = await browser_open('192.0.2.1');
        await sign_in(laptop, 'ann@corp.test', 'anns-pass-123');
        await browser_post(laptop, '/auth/sign-out', {});

        const mallory = await browser_open('203.0.113.50');
        for (let round = 0; round < 2; round++) {
            await db('magic_links').update({created_at: new Date(Date.now() - 2*60*1000)});
            await browser_post(mallory, '/auth/magic-link/request', {email: 'ann@corp.test'});
            for (let i = 0; i < 5; i++) {
                await browser_post(mallory, '/auth/magic-link/confirm', {email: 'ann@corp.test', code: '000000'});
            }
        }

        const phone = await browser_open('198.51.100.200');
        assert.deepStrictEqual(await sign_in_with_code(this, phone, 'ann@corp.test'), {error: TOO_MANY_CODES, authenticated: false});
        assert.deepStrictEqual(await sign_in_with_code(this, laptop, 'ann@corp.test'), {error: null, authenticated: true});
    });

    it('lets Ann\'s laptop sign in beside a mark cookie a sibling host planted, full of other tokens', async function () {
        await this.add_user({username: 'ann', password: 'anns-pass-123'});
        const laptop = await browser_open('192.0.2.1');
        await sign_in(laptop, 'ann', 'anns-pass-123');
        await browser_post(laptop, '/auth/sign-out', {});
        const planted = Array.from({length: 40}, (v, i) => String(i).padStart(32, 'm')).join('.');
        laptop.cookie_by_name.set('planted', `${browser_mark_cookie_name()}=${planted}`);

        await mallory_guess_eleven('ann');
        assert.deepStrictEqual(await sign_in(laptop, 'ann', 'anns-pass-123'), {error: null, authenticated: true});
    });

    it('carries the marks of two accounts in one browser, and each spares its own name', async function () {
        await this.add_user({username: 'ann', password: 'anns-pass-123'});
        await this.add_user({username: 'bob', password: 'bobs-pass-123'});
        const family = await browser_open('192.0.2.1');
        await sign_in(family, 'ann', 'anns-pass-123');
        await browser_post(family, '/auth/sign-out', {});
        await sign_in(family, 'bob', 'bobs-pass-123');
        await browser_post(family, '/auth/sign-out', {});
        assert.strictEqual(family.cookie_by_name.get(browser_mark_cookie_name()).split('=')[1].split('.').length, 2);

        await mallory_guess_eleven('ann');
        await mallory_guess_eleven('bob');
        assert.deepStrictEqual(await sign_in(family, 'ann', 'anns-pass-123'), {error: null, authenticated: true});
        await browser_post(family, '/auth/sign-out', {});
        assert.deepStrictEqual(await sign_in(family, 'bob', 'bobs-pass-123'), {error: null, authenticated: true});
    });

    it('sets the mark for 400 days, to Authwall\'s pages alone, unread by a script, and ends it with the account', async function () {
        await this.add_user({username: 'ann', password: 'anns-pass-123'});
        const laptop = await browser_open('192.0.2.1');
        const set_cookies = await sign_in_set_cookies(laptop, 'ann', 'anns-pass-123');
        const mark = set_cookies.find(v => v.startsWith(`${browser_mark_cookie_name()}=`));
        assert.match(mark, /^authwall\.sid\.mark=[0-9a-zA-Z]{32}; Path=\/auth; Max-Age=34560000; HttpOnly; SameSite=Lax$/);
        // The database keeps no token, only its hash.
        const [row] = await db('browser_marks');
        assert.strictEqual(mark.includes(row.token_hash), false);

        await db('browser_marks').update({used_at: new Date(Date.now() - 401*24*60*60*1000)});
        await browser_post(laptop, '/auth/sign-out', {});
        await mallory_guess_eleven('ann');
        assert.strictEqual((await sign_in(laptop, 'ann', 'anns-pass-123')).error, TOO_MANY);

        await users_remove(row.user_id);
        assert.deepStrictEqual(await db('browser_marks'), []);
    });

});

// Mallory's ten wrong passwords for the name and his eleventh, each from an
// address of its own: the words the sign-in page shows him.
async function mallory_guess_eleven(name)
{
    const out = [];
    for (let i = 1; i <= 11; i++) {
        const browser = await browser_open(`198.51.100.${i}`);
        out.push((await sign_in(browser, name, `guess-${i}`)).error);
    }
    return out;
}

// A sign-in in this browser: what /auth/status then says.
async function sign_in(browser, username, password)
{
    await browser_post(browser, '/auth/sign-in', {username, password});
    const {error, authenticated} = await browser_get_json(browser, '/auth/status');
    return {error, authenticated};
}

// A sign-in in this browser: the cookies its answer sets.
async function sign_in_set_cookies(browser, username, password)
{
    const response = await browser_post(browser, '/auth/sign-in', {username, password});
    return response.headers.getSetCookie();
}

// A code asked in this browser and typed in it: what /auth/status then says.
async function sign_in_with_code(ctx, browser, email)
{
    await db('magic_links').update({created_at: new Date(Date.now() - 2*60*1000)});
    const mails_before = ctx.sent_emails.length;
    await browser_post(browser, '/auth/magic-link/request', {email});
    await ctx.wait_for_emails(mails_before + 1);
    const {code} = ctx.sent_emails.at(-1).placeholders;
    await browser_post(browser, '/auth/magic-link/confirm', {email, code});
    const {error, authenticated} = await browser_get_json(browser, '/auth/status');
    return {error, authenticated};
}

// A mailed link opened in this browser, as its page posts it.
async function browser_open_link(browser, link)
{
    const {pathname, searchParams} = new URL(link, config.public_url);
    await (await browser_fetch(browser, `${pathname}?${searchParams}`, {})).text();
    await (await browser_fetch(browser, `${pathname}/open?${searchParams}`, {})).text();
    await browser_post(browser, `${pathname}/open`, {token: searchParams.get('token') ?? ''});
}

// A new browser at `address`, as a proxy in front writes it.
async function browser_open(address)
{
    const out = {address, cookie_by_name: new Map()};
    await browser_get_json(out, '/auth/status');
    return out;
}

async function browser_get_json(browser, path)
{
    const response = await browser_fetch(browser, path, {});
    return response.json();
}

// A form of Authwall's pages posted in this browser, with its session's token.
async function browser_post(browser, path, fields)
{
    const {csrf_token} = await browser_get_json(browser, '/auth/status');
    const body = JSON.stringify({...fields, _csrf: csrf_token});
    const response = await browser_fetch(browser, path, {method: 'POST', body, headers: {'Content-Type': 'application/json'}});
    await response.text();
    return response;
}

async function browser_fetch(browser, path, options)
{
    const headers = {...options.headers, 'X-Forwarded-For': browser.address, Cookie: Array.from(browser.cookie_by_name.values()).join('; ')};
    const response = await fetch(`${config.public_url}${path}`, {...options, headers, redirect: 'manual'});
    for (const set_cookie of response.headers.getSetCookie()) {
        const pair = set_cookie.split(';')[0];
        const name = pair.split('=')[0];
        if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(set_cookie)) {
            browser.cookie_by_name.delete(name);
        }
        else {
            browser.cookie_by_name.set(name, pair);
        }
    }
    return response;
}

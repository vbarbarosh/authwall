const assert = require('assert');
const config = require('../../../config');
const const_auth_event = require('../../../src/helpers/const/const_auth_event');
const const_auth_event_status = require('../../../src/helpers/const/const_auth_event_status');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const records_prune = require('../../../src/helpers/records_prune');
const wait_for_email = require('../../wait_for_email');

const TOO_MANY = 'Too many requests, please try again later';
const WRONG = 'Invalid username or password';

// See password_guesses_at_one_name_stop_at_ten_an_hour.md.
describe('Password guesses at one name stop at ten an hour | stories', function () {

    it('refuses the eleventh guess at Ann\'s address uncompared, from any address, and her own password too', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});
        assert.deepStrictEqual(await name_guess_ten('ann@corp.test'), Array(10).fill(WRONG));

        assert.deepStrictEqual(await sign_in_from('203.0.113.11', 'ann@corp.test', 'guess-11'), {error: TOO_MANY, authenticated: false});
        assert.deepStrictEqual(await sign_in_from('192.0.2.1', 'ann@corp.test', 'anns-pass-123'), {error: TOO_MANY, authenticated: false});
        assert.strictEqual(await passwords_count_compared(), 10);

        const {uid} = await db('users').first('uid');
        assert.ok(this.written_logs.some(v => v.includes(`[password_try_refused] user_uid=${uid} ip=192.0.2.1`)));
    });

    it('answers an address or a username no account holds the same, after the same tries', async function () {
        await this.add_user({username: 'ann', email: 'ann@corp.test', password: 'anns-pass-123'});
        const answers_by_name = {};
        for (const name of ['ann@corp.test', 'nobody@corp.test', 'ann', 'nobody']) {
            answers_by_name[name] = [...await name_guess_ten(name), (await sign_in_from('203.0.113.11', name, 'guess-11')).error];
        }
        assert.deepStrictEqual(answers_by_name['nobody@corp.test'], answers_by_name['ann@corp.test']);
        assert.deepStrictEqual(answers_by_name['nobody'], answers_by_name['ann']);
        assert.deepStrictEqual(answers_by_name['ann'], [...Array(10).fill(WRONG), TOO_MANY]);
        assert.ok(this.written_logs.some(v => v.includes('[password_try_refused] user_uid=null ip=203.0.113.11')));
    });

    it('counts every spelling of an address as one name', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});
        for (const [i, spelling] of ['ANN@corp.test', ' ann@corp.test ', 'Ann@Corp.Test', 'ann@CORP.TEST', 'ann@corp.test'].entries()) {
            assert.strictEqual((await sign_in_from(`198.51.100.${i + 1}`, spelling, 'guess-a')).error, WRONG);
            assert.strictEqual((await sign_in_from(`198.51.100.${i + 6}`, spelling, 'guess-b')).error, WRONG);
        }
        assert.strictEqual((await sign_in_from('203.0.113.11', 'aNN@corp.test', 'anns-pass-123')).error, TOO_MANY);
    });

    it('gives Ann\'s right password its try back: she mistypes three times, then signs in as often as she likes', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});
        for (const guess of ['anns-pass-12', 'anns-pass-1234', 'Anns-pass-123']) {
            assert.strictEqual((await sign_in_from('192.0.2.1', 'ann@corp.test', guess)).error, WRONG);
        }
        for (let i = 0; i < 12; i++) {
            assert.deepStrictEqual(await sign_in_from('192.0.2.1', 'ann@corp.test', 'anns-pass-123'), {error: null, authenticated: true});
        }
        assert.strictEqual((await db('password_tries')).length, 3);
    });

    it('lets Ann sign in once the guesses are an hour old, and keeps no try older than the hour', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});
        await name_guess_ten('ann@corp.test');
        await name_guess_ten('bob@corp.test');
        assert.strictEqual((await sign_in_from('192.0.2.1', 'ann@corp.test', 'anns-pass-123')).error, TOO_MANY);

        await db('password_tries').update({created_at: new Date(Date.now() - 61*60*1000)});
        assert.deepStrictEqual(await sign_in_from('192.0.2.1', 'ann@corp.test', 'anns-pass-123'), {error: null, authenticated: true});
        // The try that signed her in gave its own back; the hourly pass takes
        // every try over the hour old, Bob's too.
        assert.strictEqual((await records_prune(new Date())).password_tries, 20);
        assert.deepStrictEqual(await db('password_tries').select('identity_value_normalized'), []);
    });

    it('lets Ann in by a sign-in link, or by a code, while her password is refused', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});
        await name_guess_ten('ann@corp.test');

        await this.http_post_json('/auth/magic-link/request', {email: 'ann@corp.test'});
        await this.wait_for_emails(1);
        await this.open_link(this.sent_emails.at(-1).placeholders.link);
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);

        this.client.cookies = new Map();
        this.sent_emails.splice(0);
        await db('magic_links').update({created_at: new Date(Date.now() - 2*60*1000)});
        await this.http_post_json('/auth/magic-link/request', {email: 'ann@corp.test'});
        const {code} = (await wait_for_email(this.sent_emails, const_email.magic_link)).placeholders;
        await this.http_post_json('/auth/magic-link/confirm', {email: 'ann@corp.test', code});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

    it('lets Ann in with the password she resets to, by her address or her username', async function () {
        config.flows.password.min_password_length = 4;
        await this.add_user({username: 'ann', email: 'ann@corp.test', password: 'anns-pass-123'});
        await name_guess_ten('ann@corp.test');
        await name_guess_ten('ann');

        await this.http_post_json('/auth/password-reset/request', {email: 'ann@corp.test'});
        await this.wait_for_emails(1);
        const {token} = this.sent_emails.find(v => v.name === const_email.password_reset).placeholders;
        await this.http_post_json('/auth/password-reset/confirm', {token, password: 'anns-new-pass', password_confirm: 'anns-new-pass'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);

        assert.deepStrictEqual(await sign_in_from('192.0.2.1', 'ann@corp.test', 'anns-new-pass'), {error: null, authenticated: true});
        assert.deepStrictEqual(await sign_in_from('192.0.2.2', 'ann', 'anns-new-pass'), {error: null, authenticated: true});
    });

    for (const [door, url, fields] of [['the password change form', '/auth/change-password', {current_password: 'anns-pass-123'}], ['the profile form', '/auth/profile', {current_password: 'anns-pass-123'}]]) {
        it(`lets Ann's phone in with the password she changes to at ${door} on her laptop`, async function () {
            await this.sign_in({username: 'ann', email: 'ann@corp.test', password: 'anns-pass-123'});
            await name_guess_ten('ann');
            assert.strictEqual((await sign_in_from('192.0.2.2', 'ann', 'anns-pass-123')).error, TOO_MANY);

            await this.http_post_json(url, {...fields, password: 'anns-new-pass', password_confirm: 'anns-new-pass'});
            assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
            assert.deepStrictEqual(await sign_in_from('192.0.2.2', 'ann', 'anns-new-pass'), {error: null, authenticated: true});
        });
    }

    it('compares no more than ten of 40 passwords sent at once [concurrent]', async function () {
        this.timeout(60000);
        // The shipped cost: each compare long enough for the whole burst to
        // arrive while the first ones run.
        config.bcrypt_rounds = 12;
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});

        const browsers = [];
        for (let i = 1; i <= 40; i++) {
            browsers.push(await browser_open(`198.51.100.${i}`));
        }
        await Promise.all(browsers.map((v, i) => sign_in_post(v, 'ann@corp.test', `guess-${i}`)));

        assert.ok(await passwords_count_compared() <= 10, `${await passwords_count_compared()} passwords compared`);

        // Over a slow line to the database most of the burst waits its turn
        // out, fewer than ten compared: later guesses bring them to ten, and
        // no further.
        await name_guess_ten('ann@corp.test');
        assert.strictEqual(await passwords_count_compared(), 10);
        assert.strictEqual((await sign_in_from('192.0.2.1', 'ann@corp.test', 'anns-pass-123')).error, TOO_MANY);
    });

    it('lets in all 20 of Ann\'s browsers that send her password at once, while ten are compared at a time [concurrent]', async function () {
        this.timeout(60000);
        config.bcrypt_rounds = 12;
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass-123'});

        const browsers = [];
        for (let i = 1; i <= 20; i++) {
            browsers.push(await browser_open(`198.51.100.${i}`));
        }
        await Promise.all(browsers.map(v => sign_in_post(v, 'ann@corp.test', 'anns-pass-123')));

        const statuses = await Promise.all(browsers.map(v => browser_get_json(v, '/auth/status')));
        assert.deepStrictEqual(statuses.map(v => v.error ?? v.authenticated), Array(20).fill(true));
        assert.deepStrictEqual(await db('password_tries'), []);
    });

});

// Ten wrong passwords for the name, each from an address of its own: the
// words the sign-in page then shows, one after another.
async function name_guess_ten(name)
{
    const out = [];
    for (let i = 1; i <= 10; i++) {
        out.push((await sign_in_from(`198.51.100.${i}`, name, `guess-${i}`)).error);
    }
    return out;
}

// One sign-in from a browser of its own at `address`, as a proxy in front
// writes it: what /auth/status then says.
async function sign_in_from(address, username, password)
{
    const browser = await browser_open(address);
    await sign_in_post(browser, username, password);
    const {error, authenticated} = await browser_get_json(browser, '/auth/status');
    return {error, authenticated};
}

// A new browser at `address`, its session and the sign-in form's token.
async function browser_open(address)
{
    const out = {address, cookie_by_name: new Map(), csrf_token: null};
    out.csrf_token = (await browser_get_json(out, '/auth/status')).csrf_token;
    return out;
}

async function browser_get_json(browser, path)
{
    const response = await browser_fetch(browser, path, {});
    return response.json();
}

async function sign_in_post(browser, username, password)
{
    const body = JSON.stringify({username, password, _csrf: browser.csrf_token});
    const response = await browser_fetch(browser, '/auth/sign-in', {method: 'POST', body, headers: {'Content-Type': 'application/json'}});
    await response.text();
}

async function browser_fetch(browser, path, options)
{
    const headers = {...options.headers, 'X-Forwarded-For': browser.address, Cookie: Array.from(browser.cookie_by_name.values()).join('; ')};
    const response = await fetch(`${config.public_url}${path}`, {...options, headers, redirect: 'manual'});
    for (const set_cookie of response.headers.getSetCookie()) {
        const pair = set_cookie.split(';')[0];
        browser.cookie_by_name.set(pair.split('=')[0], pair);
    }
    return response;
}

// The passwords compared at sign-in: each wrong one leaves its failure.
async function passwords_count_compared()
{
    const [{failures}] = await db('auth_events').where({event_type: const_auth_event.sign_in, event_status: const_auth_event_status.failure}).count('* AS failures');
    return Number(failures);
}

const assert = require('assert');
const config = require('../../../config');
const const_auth_event = require('../../../src/helpers/const/const_auth_event');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');

const LAPTOP = {address: '192.0.2.1', user_agent: 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0'};
const PHONE = {address: '192.0.2.2', user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'};
const SIDS_BROWSER = {address: '198.51.100.7', user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'};

// See sign_in_from_a_new_browser_asks_was_this_you.md.
describe('Sign-in from a new browser asks "Was this you?" | stories', function () {

    beforeEach(function () {
        config.flows.password.min_password_length = 4;
        config.personal_access_tokens.enabled = true;
    });

    it('mails Ann a letter of its own when Sid signs in with her password, and the everyday one for her laptop', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass'});
        const laptop = browser_open(LAPTOP);
        await sign_in(laptop, 'ann@corp.test', 'anns-pass');
        await this.wait_for_emails(1);
        assert.strictEqual(this.sent_emails[0].name, const_email.new_sign_in);

        await sign_in(browser_open(SIDS_BROWSER), 'ann@corp.test', 'anns-pass');
        await this.wait_for_emails(2);
        const {name, to, placeholders} = this.sent_emails[1];
        assert.deepStrictEqual({name, to, ip: placeholders.ip, ua: placeholders.ua}, {
            name: const_email.new_sign_in_from_new_browser,
            to: 'ann@corp.test',
            ip: '198.51.100.7',
            ua: 'Chrome on Windows',
        });

        await browser_post(laptop, '/auth/sign-out', {});
        await sign_in(laptop, 'ann@corp.test', 'anns-pass');
        await this.wait_for_emails(3);
        assert.strictEqual(this.sent_emails[2].name, const_email.new_sign_in);

        const events = await db('auth_events').where({event_type: const_auth_event.sign_in}).orderBy('id').pluck('custom');
        assert.deepStrictEqual(events.map(v => json(v).is_new_browser), [false, true, false]);
    });

    it('signs Sid out and refuses his token once Ann sets a new password by the letter\'s link', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass'});
        const laptop = browser_open(LAPTOP);
        await sign_in(laptop, 'ann@corp.test', 'anns-pass');
        const sid = browser_open(SIDS_BROWSER);
        await sign_in(sid, 'ann@corp.test', 'anns-pass');
        const sids_token = await token_create(sid, 'anns-pass');
        assert.strictEqual(await token_status(sids_token), 200);
        await this.wait_for_emails(4);

        const {reset_link} = this.sent_emails.find(v => v.name === const_email.new_sign_in_from_new_browser).placeholders;
        const {pathname, searchParams} = new URL(reset_link);
        assert.strictEqual(pathname, config.pages.password_reset_request);
        await browser_post(laptop, '/auth/password-reset/request', {email: searchParams.get('email')});
        await this.wait_for_emails(5);
        const {token} = this.sent_emails.find(v => v.name === const_email.password_reset).placeholders;
        await browser_post(laptop, '/auth/password-reset/confirm', {token, password: 'anns-new-pass', password_confirm: 'anns-new-pass'});

        assert.strictEqual((await browser_get_json(sid, '/auth/status')).authenticated, false);
        assert.strictEqual(await token_status(sids_token), 401);
        assert.strictEqual((await sign_in(sid, 'ann@corp.test', 'anns-pass')).authenticated, false);
        assert.strictEqual((await sign_in(laptop, 'ann@corp.test', 'anns-new-pass')).authenticated, true);
    });

    it('asks once about Ann\'s new phone, signed in by a mailed code', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass'});
        await sign_in(browser_open(LAPTOP), 'ann@corp.test', 'anns-pass');
        await this.wait_for_emails(1);

        const phone = browser_open(PHONE);
        await browser_post(phone, '/auth/magic-link/request', {email: 'ann@corp.test'});
        await this.wait_for_emails(2);
        await browser_post(phone, '/auth/magic-link/confirm', {email: 'ann@corp.test', code: this.sent_emails[1].placeholders.code});
        await this.wait_for_emails(3);
        await browser_post(phone, '/auth/sign-out', {});
        await sign_in(phone, 'ann@corp.test', 'anns-pass');
        await this.wait_for_emails(4);

        const names = this.sent_emails.map(v => v.name);
        assert.deepStrictEqual(names, [const_email.new_sign_in, const_email.magic_link, const_email.new_sign_in_from_new_browser, const_email.new_sign_in]);
    });

    it('takes a browser that signed in to another account alone for a new one', async function () {
        await this.add_user({email: 'ann@corp.test', password: 'anns-pass'});
        await this.add_user({email: 'sid@corp.test', password: 'sids-pass'});
        await sign_in(browser_open(LAPTOP), 'ann@corp.test', 'anns-pass');
        const sid = browser_open(SIDS_BROWSER);
        await sign_in(sid, 'sid@corp.test', 'sids-pass');
        await this.wait_for_emails(2);

        await sign_in(sid, 'ann@corp.test', 'anns-pass');
        await this.wait_for_emails(3);
        assert.strictEqual(this.sent_emails[2].name, const_email.new_sign_in_from_new_browser);
    });

    it('mails nothing to an account with no confirmed address, and signs it in', async function () {
        await this.add_user({username: 'ann', password: 'anns-pass'});
        assert.strictEqual((await sign_in(browser_open(LAPTOP), 'ann', 'anns-pass')).authenticated, true);
        assert.strictEqual((await sign_in(browser_open(SIDS_BROWSER), 'ann', 'anns-pass')).authenticated, true);
        assert.deepStrictEqual(this.sent_emails, []);
    });

});

// A json column: MySQL and PostgreSQL give it parsed, SQLite as its text.
function json(value)
{
    return (typeof value === 'string') ? JSON.parse(value) : value;
}

// A sign-in in this browser: what /auth/status then says.
async function sign_in(browser, username, password)
{
    await browser_post(browser, '/auth/sign-in', {username, password});
    const {error, authenticated} = await browser_get_json(browser, '/auth/status');
    return {error, authenticated};
}

// An access token made in this browser, the password given when asked.
async function token_create(browser, password)
{
    await browser_post(browser, '/auth/personal-access-tokens', {label: 'mine'});
    const {confirmation} = await browser_get_json(browser, '/auth/status');
    await browser_post(browser, '/auth/confirm', {password, confirmation_uid: confirmation.uid});
    const {token} = JSON.parse(await browser_post(browser, '/auth/personal-access-tokens', {label: 'mine'}));
    return token;
}

// What the app behind Authwall is asked for with this token: the status.
async function token_status(token)
{
    const response = await fetch(`${config.public_url}/`, {headers: {Authorization: `Bearer ${token}`}, redirect: 'manual'});
    await response.text();
    return response.status;
}

// A new browser at `address`, as a proxy in front writes it.
function browser_open({address, user_agent})
{
    return {address, user_agent, cookie_by_name: new Map()};
}

async function browser_get_json(browser, path)
{
    const response = await browser_fetch(browser, path, {});
    return response.json();
}

// A form of Authwall's pages posted in this browser, with its session's
// token: the answer's text.
async function browser_post(browser, path, fields)
{
    const {csrf_token} = await browser_get_json(browser, '/auth/status');
    const body = JSON.stringify({...fields, _csrf: csrf_token});
    const response = await browser_fetch(browser, path, {method: 'POST', body, headers: {'Content-Type': 'application/json'}});
    return response.text();
}

async function browser_fetch(browser, path, options)
{
    const headers = {...options.headers, 'User-Agent': browser.user_agent, 'X-Forwarded-For': browser.address, Cookie: Array.from(browser.cookie_by_name.values()).join('; ')};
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

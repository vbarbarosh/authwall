const bcrypt = require('bcrypt');
const open_e2e_db = require('./open_e2e_db');
const random_uid_user_identity = require('../../src/helpers/random/random_uid_user_identity');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const {test, expect} = require('@playwright/test');

const PAGE = '/private/page';

// The verify pages keep the page a sign-in was asked for, as ?return=: Send,
// adding an address and the code carry it, and the code ends there. The e2e
// server holds no one (confirmation is not required there), so a held
// sign-up's answer, and an add's, are played to the page; the server's own
// part is tests/api/stories/sign_up_from_a_page_lands_on_the_code_and_comes_back_to_it.test.js.
test.describe('Verify pages keep the return', function () {

    test('a sign-up from a page lands on the code, which goes back to the page', async function ({page}) {
        const email = `ret-${random_uid_user_identity()}@authwall.test`.toLowerCase();
        await page.route('/auth/sign-up**', async function (route) {
            if (route.request().method() !== 'POST') {
                await route.continue();
                return;
            }
            const response = await route.fetch();
            await route.fulfill({response, json: {next: urlmod('/auth/email-verify/sent', {return: PAGE})}});
        });
        await page.goto(urlmod('/auth/sign-up', {return: PAGE}));
        await page.locator('#su-email').fill(email);
        await page.locator('#su-pass').fill('ret-pass-1234');
        await page.locator('#su-pass2').fill('ret-pass-1234');
        await page.locator('#su-submit').click();

        await expect(page.locator('#ev-code-otp .otp-input').first()).toBeVisible();
        expect(new URL(page.url()).searchParams.get('return')).toBe(PAGE);
        await code_type(page, email);
        await page.waitForURL(v => v.pathname === PAGE);
    });

    for (const [name, return_url, end] of [['the page', PAGE, PAGE], ['no return', null, '/auth/email-verify/success']]) {
        test(`Send on the held page, with ${name}, lands on the code, which ends on ${end}`, async function ({page}) {
            const email = await email_account_sign_up(page);
            await page.goto(urlmod('/auth/email-verify', {return: return_url}));
            await page.locator('#ev-submit').click();

            await expect(page.locator('#ev-code-otp .otp-input').first()).toBeVisible();
            expect(new URL(page.url()).pathname).toBe('/auth/email-verify/sent');
            expect(new URL(page.url()).searchParams.get('return')).toBe(return_url);
            await code_type(page, email);
            await page.waitForURL(v => v.pathname === end);
        });
    }

    test('a return to another site on the held page is never followed: the code ends on Email verified!', async function ({page, baseURL}) {
        const email = await email_account_sign_up(page);
        await page.goto(urlmod('/auth/email-verify', {return: 'https://evil.test/'}));
        await page.locator('#ev-submit').click();

        await expect(page.locator('#ev-code-otp .otp-input').first()).toBeVisible();
        await code_type(page, email);
        await page.waitForURL(v => v.pathname === '/auth/email-verify/success');
        expect(new URL(page.url()).origin).toBe(new URL(baseURL).origin);
    });

    test('an address added on the held page carries its return to the code', async function ({page}) {
        const status = await (await page.request.get('/auth/status')).json();
        await page.request.post('/auth/sign-up', {form: {username: `ret${Date.now().toString(36)}`, password: 'ret-pass-1234', password_confirm: 'ret-pass-1234', _csrf: status.csrf_token}});
        let posted = null;
        await page.route('/auth/email/add**', async function (route) {
            posted = route.request().url();
            await route.fulfill({json: {next: urlmod('/auth/email-verify/sent', {return: PAGE})}});
        });
        await page.goto(urlmod('/auth/email-verify', {return: PAGE}));
        await page.locator('#ev-add-email').fill('ret@authwall.test');
        await page.locator('#ev-add-submit').click();

        await expect(page.locator('#ev-code-otp .otp-input').first()).toBeVisible();
        expect(new URL(posted).searchParams.get('return')).toBe(PAGE);
        expect(new URL(page.url()).searchParams.get('return')).toBe(PAGE);
    });

});

// An account with an address still to confirm, signed in in this browser,
// with no confirmation mailed yet, so Send sends one.
async function email_account_sign_up(page)
{
    await using db = open_e2e_db();
    const email = `ret-${random_uid_user_identity()}@authwall.test`.toLowerCase();
    const status = await (await page.request.get('/auth/status')).json();
    await page.request.post('/auth/sign-up', {form: {email, password: 'ret-pass-1234', password_confirm: 'ret-pass-1234', _csrf: status.csrf_token}});
    await db('email_verify_tokens').where({email_normalized: email}).del();
    return email;
}

// The e2e mailer delivers nothing: the mailed code is set to one the test knows.
async function code_type(page, email)
{
    await using db = open_e2e_db();
    const token = await db('email_verify_tokens').where({email_normalized: email}).orderBy('id', 'desc').first();
    await db('email_verify_tokens').where({id: token.id}).update({code_hash: await bcrypt.hash('123456', 4)});
    const inputs = page.locator('#ev-code-otp .otp-input');
    for (let i = 0; i < 6; ++i) {
        await inputs.nth(i).fill('123456'[i]);
    }
    await page.locator('#ev-code-submit').click();
}

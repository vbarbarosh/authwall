const bcrypt = require('bcrypt');
const open_e2e_db = require('./open_e2e_db');
const random_uid_user_identity = require('../../src/helpers/random/random_uid_user_identity');
const {test, expect} = require('@playwright/test');

// The code works only in a browser that asked for it, the page says: in
// another tab of it too, and in no browser that asked for none. The page asks
// the server either way, and says what it answered.
test.describe('magic code typed in another tab', function () {

    test('another tab of the browser that asked signs in', async function ({page, context}) {
        await magic_code_ask(page);
        const tab = await context.newPage();
        await tab.goto('/auth/magic-link/confirm');
        await magic_code_type(tab);
        await expect(tab).not.toHaveURL(/\/auth\/magic-link\/confirm/);
        expect((await (await tab.request.get('/auth/status')).json()).authenticated).toBe(true);
    });

    test('a browser that asked for no code is told so, and stays out', async function ({page, browser, baseURL}) {
        await magic_code_ask(page);
        const other_context = await browser.newContext({baseURL});
        await using _ = {[Symbol.asyncDispose]: () => other_context.close()};
        const other = await other_context.newPage();
        await other.goto('/auth/magic-link/confirm');
        await magic_code_type(other);
        await expect(other.getByTestId('magic-confirm-view')).toContainText('This browser asked for no code: ask for one here');
        expect((await (await other.request.get('/auth/status')).json()).authenticated).toBe(false);
    });

});

// The e2e mailer delivers nothing: the mailed code is set to one the test knows.
async function magic_code_ask(page)
{
    await using db = open_e2e_db();
    const email = `tab-${random_uid_user_identity()}@authwall.test`;
    const owner = await db('user_identities').where({type: 'username', value_normalized: 'foo'}).first();
    const now = new Date();
    await db('user_identities').insert({
        uid: random_uid_user_identity(), user_id: owner.user_id, type: 'email', value: email, value_normalized: email,
        verified_at: now, created_at: now, updated_at: now,
    });
    await page.goto('/auth/magic-link');
    await page.getByTestId('magic-request-email').fill(email);
    await page.getByTestId('magic-request-submit').click();
    await expect(page.getByTestId('magic-sent-view')).toBeVisible();
    const challenge = await db('magic_links').where({email_normalized: email}).first();
    await db('magic_links').where({id: challenge.id}).update({code_hash: await bcrypt.hash('123456', 4)});
}

async function magic_code_type(page)
{
    const inputs = page.getByTestId('magic-confirm-view').locator('.otp-input');
    for (let i = 0; i < 6; ++i) {
        await inputs.nth(i).fill('123456'[i]);
    }
    await page.getByTestId('magic-confirm-submit').click();
}

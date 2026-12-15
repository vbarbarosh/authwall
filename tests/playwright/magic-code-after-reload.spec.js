const bcrypt = require('bcrypt');
const open_e2e_db = require('./open_e2e_db');
const random_uid_user_identity = require('../../src/helpers/random/random_uid_user_identity');
const {test, expect} = require('@playwright/test');

// The code works only in a browser that asked for it, the page says. A phone
// reloads a tab when the person goes to the mail app and back: the code is
// typed on the reloaded page of the same browser
test.describe('magic code typed after the page reloads', function () {

    test.beforeEach(async function ({page}) {
        await using db = open_e2e_db();
        const email = `reload-${random_uid_user_identity()}@authwall.test`;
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

        // The e2e mailer delivers nothing: the mailed code is set to one the test knows.
        const challenge = await db('magic_links').where({email_normalized: email}).first();
        await db('magic_links').where({id: challenge.id}).update({code_hash: await bcrypt.hash('123456', 4)});

        await page.getByTestId('magic-notice-code').click();
        await page.reload();
        const inputs = page.getByTestId('magic-confirm-view').locator('.otp-input');
        for (let i = 0; i < 6; ++i) {
            await inputs.nth(i).fill('123456'[i]);
        }
        await page.getByTestId('magic-confirm-submit').click();
    });

    test('signs in and leaves the code page', async function ({page}) {
        await expect(page).not.toHaveURL(/\/auth\/magic-link\/confirm/);
    });

});

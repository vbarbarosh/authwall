const sign_in_as_seeded_user = require('./sign_in_as_seeded_user');
const {expect, test} = require('@playwright/test');

// A page open to guests and signed-in people alike (/landing, in
// AUTHWALL_OPTIONAL_AUTH_PATHS of playwright.config.js) links to
// /auth/sign-out?return=/landing. The Sign out button posted without the
// return, and the person was left on the sign-in form. See
// tests/api/stories/sign_out_link_comes_back_to_its_page.md.
test.describe('sign-out with a return', function () {

    test('comes back to the page it was asked to, signed out', async function ({page}) {
        await sign_in_as_seeded_user(page);
        await expect(page).not.toHaveURL(/\/auth\/sign-in/);
        await page.goto('/auth/sign-out?return=%2Flanding');
        await page.getByTestId('signout-submit').click();
        await expect(page).toHaveURL('/landing');
        await expect(page.locator('body')).toContainText('authwall_testing_echo_server');
        await expect(page.locator('body')).not.toContainText('x-auth-user');
    });

});

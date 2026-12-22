const {test, expect} = require('@playwright/test');

// Control for password-reset-dead-link-told-on-open.spec.js: a dead sign-in
// link says so when it opens.
test.describe('a dead sign-in link', function () {

    test('says so when it opens', async function ({page}) {
        await page.goto('/auth/magic-link/confirm?token=' + 'ab'.repeat(32));
        await expect(page.getByText(/invalid .*(link|token)|(link|token) .*(expired|already used)/i)).toBeVisible();
    });

});

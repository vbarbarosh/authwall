const {sign_in_as_seeded_user} = require('./helpers');
const {test, expect} = require('@playwright/test');

// A person on a shared computer reads an app page, signs out, and the next
// person presses Back. The app answers without Cache-Control, as most apps do;
// the browser shows its copy of the page from history unless the sign-out
// tells it to drop the site's cache.
test.describe('back after sign-out to an app page', function () {

    test.beforeEach(async function ({page}) {
        await sign_in_as_seeded_user(page, {path: '/auth/sign-in?return=%2Fwiki%2Fsalaries'});
        await expect(page.getByText('authwall_testing_echo_server')).toBeVisible();
        await page.goto('/auth/sign-out');
        await page.getByTestId('signout-submit').click();
        await expect(page.getByTestId('signin-view')).toBeVisible();
    });

    test('shows the sign-in view, not the app page', async function ({page}) {
        await page.goBack();
        await page.goBack();
        await expect(page.getByTestId('signin-view')).toBeVisible();
    });

});

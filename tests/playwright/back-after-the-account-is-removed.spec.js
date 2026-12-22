const {test, expect} = require('@playwright/test');

// A person on a shared computer reads an app page and removes their account,
// and the next person presses Back, as after a sign-out
// (back-after-sign-out-to-an-app-page.spec.js): the browser shows its copy of
// the page from history unless the removal tells it to drop the site's pages.
test.describe('back after the account is removed', function () {

    test.beforeEach(async function ({page}) {
        const username = `pw${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const status = await (await page.request.get('/auth/status')).json();
        await page.request.post('/auth/sign-up', {form: {username, password: 'pass1234', password_confirm: 'pass1234', _csrf: status.csrf_token}});
        await page.goto('/wiki/salaries');
        await expect(page.getByText('authwall_testing_echo_server')).toBeVisible();

        await page.goto('/auth/profile');
        await page.getByTestId('profile-remove-confirm').fill('DELETE');
        await page.getByTestId('profile-remove-account').click();
        await page.getByTestId('confirm-password').fill('pass1234');
        await page.getByTestId('confirm-password-submit').click();
        await page.waitForURL(v => v.pathname === '/auth/profile');
        await page.getByTestId('profile-remove-confirm').fill('DELETE');
        await page.getByTestId('profile-remove-account').click();
        await expect(page.getByTestId('signin-view')).toBeVisible();
    });

    test('shows the sign-in view, not the app page', async function ({page}) {
        // Picked from the Back button's list: the profile, the confirmation
        // and the profile again stand between.
        await page.evaluate(() => window.history.go(-4));
        await page.waitForURL(v => v.pathname !== '/auth/sign-in' || v.searchParams.get('return') === '/wiki/salaries');
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await expect(page).toHaveURL('/auth/sign-in?return=%2Fwiki%2Fsalaries');
    });

});

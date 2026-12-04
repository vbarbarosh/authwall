const {test, expect} = require('@playwright/test');

// The sign-in form offers "Forgot password?" only where a reset can be
// asked: a reset is mailed, and /auth/status says whether the mailer is on
// in actions.can_change_email. The e2e server has one; an install without
// it is drawn from the status it answers.
test.describe('Forgot password? only with a mailer', function () {

    test('is not offered without a mailer', async function ({page}) {
        await page.route('**/auth/status', async function (route) {
            const response = await route.fetch();
            const status = await response.json();
            status.actions = {...status.actions, can_change_email: false};
            delete status.flows.confirm_email;
            await route.fulfill({response, json: status});
        });
        await page.goto('/auth/sign-in');
        await expect(page.getByTestId('signin-password')).toBeVisible();
        await expect(page.getByText('Forgot password?', {exact: true})).toBeHidden();
    });

    test('is offered with a mailer and opens the reset form', async function ({page}) {
        await page.goto('/auth/sign-in');
        await page.getByText('Forgot password?', {exact: true}).click();
        await expect(page.getByRole('heading', {name: 'Reset your password'})).toBeVisible();
    });

});

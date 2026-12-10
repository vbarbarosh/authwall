const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// The profile offers "Verify →" on an unconfirmed address only where a
// verification can be asked: it is mailed, and /auth/status says whether the
// mailer is on in actions.can_change_email. The e2e server has one; an
// install without it is drawn from the status it answers.
test.describe('Verify → only with a mailer', function () {

    test('is not offered without a mailer', async function ({page}) {
        const {email} = await sign_up_with_primary(page, {primary: false});
        await page.route('**/auth/status', async function (route) {
            const response = await route.fetch();
            const status = await response.json();
            status.actions = {...status.actions, can_change_email: false};
            await route.fulfill({response, json: status});
        });
        await page.goto('/auth/profile');
        const row = page.locator('#p-connections .connection-item', {hasText: email});
        await expect(row.getByText('Unverified')).toBeVisible();
        await expect(row.getByRole('button', {name: 'Verify →'})).toHaveCount(0);
    });

    test('is offered with a mailer and opens "Verify your email"', async function ({page}) {
        const {email} = await sign_up_with_primary(page, {primary: false});
        await page.goto('/auth/profile');
        const row = page.locator('#p-connections .connection-item', {hasText: email});
        await row.getByRole('button', {name: 'Verify →'}).click();
        await expect(page.getByRole('heading', {name: 'Verify your email'})).toBeVisible();
    });

});

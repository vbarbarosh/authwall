const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// The control: a confirmed address (Primary, Change, Remove) is shown in its
// row at 1280 px.
test.describe('the profile with a confirmed address, 1280px wide', function () {

    let email;

    test.beforeEach(async function ({page}) {
        await page.setViewportSize({width: 1280, height: 800});
        ({email} = await sign_up_with_primary(page));
        await page.goto('/auth/profile');
        await expect(page.getByTestId('profile-view')).toBeVisible();
    });

    test('shows the address in its row', async function ({page}) {
        await expect(page.locator('#p-connections .connection-item').filter({hasText: 'Primary'}).getByText(email)).toBeVisible();
    });

});

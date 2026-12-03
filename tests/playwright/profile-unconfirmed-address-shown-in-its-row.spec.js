const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// A person whose address is not confirmed yet (a typo at sign-up, the case the
// profile's Remove and add are for) gets the address row with Unverified,
// Verify, Change and Remove side by side, on a screen of any width: the address
// itself is squeezed to nothing and the Unverified badge lies over the word
// Email.
test.describe('the profile with an unconfirmed address, 1280px wide', function () {

    let email;

    test.beforeEach(async function ({page}) {
        await page.setViewportSize({width: 1280, height: 800});
        ({email} = await sign_up_with_primary(page, {primary: false}));
        await page.goto('/auth/profile');
        await expect(page.getByTestId('profile-view')).toBeVisible();
    });

    test('shows the address in its row', async function ({page}) {
        await expect(page.locator('#p-connections .connection-item').filter({hasText: 'Unverified'}).getByText(email)).toBeVisible();
    });

});

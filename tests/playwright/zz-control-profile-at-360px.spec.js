const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// The control of profile-at-320px.spec.js: at 360 px the address row's
// buttons fit in the window.
test.describe('the profile page at 360px (control)', function () {

    test.beforeEach(async function ({page}) {
        await page.setViewportSize({width: 360, height: 700});
        await sign_up_with_primary(page);
        await page.goto('/auth/profile');
        await expect(page.getByTestId('profile-view')).toBeVisible();
    });

    test('keeps the address row\'s Remove button inside the window', async function ({page}) {
        const right = await page.getByTestId('profile-view').getByRole('button', {name: 'Remove'}).evaluate(v => v.getBoundingClientRect().right);
        expect(right).toBeLessThanOrEqual(360);
    });

});

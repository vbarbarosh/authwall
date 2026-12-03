const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// The profile page at 320 px wide (a narrow phone, and what 400 % zoom leaves
// of a 1280 px screen): the row of the primary address pushes its Remove
// button past the window's edge, cut to "Remo", and its Primary badge lies
// over the word Email; Upload photo lies over the name. From 360 px it holds.
test.describe('the profile page at 320px', function () {

    test.beforeEach(async function ({page}) {
        await page.setViewportSize({width: 320, height: 700});
        await sign_up_with_primary(page);
        await page.goto('/auth/profile');
        await expect(page.getByTestId('profile-view')).toBeVisible();
    });

    test('keeps the address row\'s Remove button inside the window', async function ({page}) {
        const right = await page.getByTestId('profile-view').getByRole('button', {name: 'Remove'}).evaluate(v => v.getBoundingClientRect().right);
        expect(right).toBeLessThanOrEqual(320);
    });

});

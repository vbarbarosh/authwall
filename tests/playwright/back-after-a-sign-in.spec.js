const {sign_in_as_seeded_user} = require('./helpers');
const {test, expect} = require('@playwright/test');

// A browser keeps the page it leaves, whole, what was typed in it too, and
// Back shows that copy: the sign-in form came back with the password in it.
// Playwright turns this off in the browsers it starts, and its headless
// shell cannot do it: these tests start the whole Chromium with it on, as
// people's browsers have it. See
// tests/api/stories/back_after_a_sign_in_shows_no_password.md.
test.use({channel: 'chromium', launchOptions: {ignoreDefaultArgs: ['--disable-back-forward-cache']}});

test.describe('back, in a browser that keeps the pages it leaves,', function () {

    test.skip(function ({browserName}) {
        return browserName !== 'chromium';
    }, 'only Chromium starts with it on');

    test('after a sign-in shows no form with the password in it', async function ({page}) {
        await sign_in_as_seeded_user(page, {path: '/auth/sign-in?return=%2Fwiki%2Fsalaries'});
        await expect(page.getByText('authwall_testing_echo_server')).toBeVisible();
        await press_back(page);
        expect(await passwords_typed(page)).toEqual([]);
        await expect(page).toHaveURL('/wiki/salaries');
    });

    test('after a sign-up shows no form with the password in it', async function ({page}) {
        await page.goto('/auth/sign-up?return=%2Fwiki%2Fsalaries');
        await expect(page.getByTestId('signup-view')).toBeVisible();
        await page.locator('#su-user').fill(`back${Date.now().toString(36)}`);
        await page.locator('#su-pass').fill('pass1234');
        await page.locator('#su-pass2').fill('pass1234');
        await page.locator('#su-submit').click();
        await expect(page.getByText('authwall_testing_echo_server')).toBeVisible();
        await press_back(page);
        expect(await passwords_typed(page)).toEqual([]);
        await expect(page).toHaveURL('/wiki/salaries');
    });

    // The browser does keep the pages it may: without this the tests above
    // would pass in one that keeps none.
    test('shows a page of the app out of what it kept', async function ({page}) {
        await sign_in_as_seeded_user(page, {path: '/auth/sign-in?return=%2Fwiki%2Fsalaries'});
        await expect(page.getByText('authwall_testing_echo_server')).toBeVisible();
        await page.evaluate(() => window.is_kept = true);
        await page.goto('/wiki/holidays');
        await press_back(page);
        await expect(page).toHaveURL('/wiki/salaries');
        expect(await page.evaluate(() => window.is_kept)).toBe(true);
    });

});

// Presses Back, and waits until another page stands whole in place of this
// one. The page itself is asked: Playwright sees no load of a kept one.
async function press_back(page)
{
    await page.evaluate(function () {
        window.is_left = true;
        setTimeout(() => window.history.back());
    });
    await expect.poll(() => page.evaluate(() => !window.is_left && (document.readyState === 'complete')).catch(() => false)).toBe(true);
}

function passwords_typed(page)
{
    return page.locator('input[type=password]').evaluateAll(function (inputs) {
        return inputs.map(v => v.value).filter(Boolean);
    });
}

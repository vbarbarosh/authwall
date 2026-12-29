const sign_in_as_seeded_user = require('./sign_in_as_seeded_user');
const {test, expect} = require('@playwright/test');

// A person signs out and presses Back, as people do. The browser shows the
// profile page again from its history, and the page, finding nobody signed
// in, stayed on a profile with "(no name)" and "Loading…" for good, where
// a visit to the same address turns to sign-in (notes/ui-contract.md). The
// same for every account view reached with nobody signed in: Back within the
// page, or a session ended in another tab. See
// tests/api/stories/account_page_after_sign_out_turns_to_sign_in.md.
test.describe('back after sign-out', function () {

    test.beforeEach(async function ({page}) {
        await sign_in_as_seeded_user(page);
        await page.goto('/auth/profile');
        await expect(page.getByTestId('profile-view')).toBeVisible();
        await page.goto('/auth/sign-out');
        await page.getByTestId('signout-submit').click();
        await expect(page.getByTestId('signin-view')).toBeVisible();
    });

    test('shows the sign-in view on the profile address', async function ({page}) {
        await page.goBack();
        await expect(page).toHaveURL(/\/auth\/(profile|sign-in)/);
        await expect(page.getByTestId('signin-view')).toBeVisible();
    });

    test('signs in again from there and lands on the profile', async function ({page}) {
        await page.goBack();
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await expect(page).toHaveURL('/auth/sign-in?return=%2Fauth%2Fprofile');
        await expect(page.getByTestId('signin-csrf')).toHaveValue(/.+/);
        await page.getByTestId('signin-username').fill('foo');
        await page.getByTestId('signin-password').fill('foo');
        await page.getByTestId('signin-submit').click();
        await expect(page).toHaveURL('/auth/profile');
        await expect(page.getByTestId('profile-view')).toBeVisible();
    });

    // Sign-in took the place of the sign-out page in the history: a browser
    // that keeps the pages it leaves showed that one again, with the name of
    // whoever signed out.
    test('leaves no sign-out page to come back to', async function ({page}) {
        await page.goBack();
        await expect(page).toHaveURL('/auth/sign-in?return=%2Fauth%2Fprofile');
        await page.goForward();
        await expect(page).toHaveURL('/auth/sign-in');
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await expect(page.getByTestId('signout-view')).toBeHidden();
    });

    test('shows the sign-in view when the profile is visited', async function ({page}) {
        await page.goto('/auth/profile');
        await expect(page).toHaveURL(/\/auth\/(profile|sign-in)/);
        await expect(page.getByTestId('signin-view')).toBeVisible();
    });

});

test.describe('an account page after a sign-out in another tab', function () {

    test('opens sign-in for the next account view', async function ({page, context}) {
        await sign_in_as_seeded_user(page);
        await page.goto('/auth/profile');
        await expect(page.getByTestId('profile-view')).toBeVisible();
        const other = await context.newPage();
        await other.goto('/auth/sign-out');
        await other.getByTestId('signout-submit').click();
        await expect(other.getByTestId('signin-view')).toBeVisible();
        await page.getByRole('button', {name: 'View sessions →'}).click();
        await expect(page).toHaveURL('/auth/sign-in?return=%2Fauth%2Fsessions');
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await expect(page.getByTestId('sessions-view')).toBeHidden();
    });

});

test.describe('the demo bar with nobody signed in', function () {

    // docs/themes.md: a click shows that screen at once, so each one can be
    // styled in turn, signed in or not.
    test('still shows the profile screen', async function ({page}) {
        await page.goto('/auth/sign-in');
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await page.locator('.demo-btn[data-goto="profile"]').click();
        await expect(page.getByTestId('profile-view')).toBeVisible();
        await page.locator('.demo-btn[data-goto="sessions"]').click();
        await expect(page.getByTestId('sessions-view')).toBeVisible();
        await page.goBack();
        await expect(page.getByTestId('profile-view')).toBeVisible();
        await page.waitForTimeout(300);
        await expect(page.getByTestId('profile-view')).toBeVisible();
    });

});

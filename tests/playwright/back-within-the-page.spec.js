const random_uid_user_identity = require('../../src/helpers/random/random_uid_user_identity');
const sign_in_as_seeded_user = require('./sign_in_as_seeded_user');
const {test, expect} = require('@playwright/test');

const TOKEN = 'awp_7Hk2Qm9xExampleTokenShownOnce0123456789';

// The views of Authwall's page stay in it, hidden, once another is shown, and
// Back shows them again. What was typed or shown for one view's time only
// goes with the view: Back brought out a new access token, "it will not be
// shown again", and the password of a sign-up that waits for its mail. See
// tests/api/stories/back_within_the_page_shows_no_secret.md.
// A status asked as a test ends is answered before the page closes.
test.afterEach(async function ({page}) {
    await page.unrouteAll({behavior: 'wait'});
});

test.describe('back within the page', function () {

    test('shows no new access token again', async function ({page}) {
        await sign_in_as_seeded_user(page);
        await page.route(v => v.pathname === '/auth/status', status_with_tokens_on);
        await page.route(v => v.pathname === '/auth/personal-access-tokens', token_made);
        await page.goto('/auth/personal-access-tokens');
        await page.locator('#pat-label').fill('ci');
        await page.locator('#pat-create').click();
        await expect(page.locator('#pat-token')).toHaveText(TOKEN);

        await page.getByText('Back to profile').filter({visible: true}).click();
        await expect(page.getByTestId('profile-view')).toBeVisible();
        expect(await page.content()).not.toContain(TOKEN);
        await page.goBack();
        await expect(page.locator('#pat-label')).toBeVisible();
        await expect(page.locator('#pat-created')).toBeHidden();
        expect(await page.content()).not.toContain(TOKEN);
    });

    // The second server holds an account until its address is confirmed.
    test('shows no password of a sign-up that waits for its mail', async function ({page}) {
        await page.goto('http://localhost:3200/auth/sign-up');
        await expect(page.getByTestId('signup-view')).toBeVisible();
        await page.locator('#su-email').fill(`back-${random_uid_user_identity()}@authwall.test`.toLowerCase());
        await page.locator('#su-pass').fill('pass1234');
        await page.locator('#su-pass2').fill('pass1234');
        await page.locator('#su-submit').click();
        await expect(page.locator('#ev-code-otp .otp-input').first()).toBeVisible();
        await page.goBack();
        await expect(page.getByTestId('signup-view')).toBeVisible();
        await expect(page.locator('#su-pass')).toHaveValue('');
        await expect(page.locator('#su-pass2')).toHaveValue('');
        await expect(page.locator('#su-strength')).toHaveClass('strength-fill ');
    });

    test('keeps no password typed on the profile and not sent', async function ({page}) {
        await sign_in_as_seeded_user(page);
        await page.goto('/auth/profile');
        await page.locator('#p-curpass').fill('foo');
        await page.locator('#p-newpass').fill('pass1234');
        await page.evaluate(() => window.view_show('sessions'));
        await expect(page.getByTestId('sessions-view')).toBeVisible();
        await page.goBack();
        await expect(page.getByTestId('profile-view')).toBeVisible();
        await expect(page.locator('#p-curpass')).toHaveValue('');
        await expect(page.locator('#p-newpass')).toHaveValue('');
    });

});

test.describe('after a sign-out', function () {

    test('the page holds nothing of the account, and Back asks who is signed in', async function ({page}) {
        const name = `back${random_uid_user_identity()}`.toLowerCase();
        await sign_up(page, name);
        await page.goto('/auth/profile');
        await expect(page.locator('#p-uid')).toHaveText(name);
        await page.evaluate(() => window.view_show('sign-out'));
        await expect(page.locator('#so-user-display')).toHaveText(name);
        await page.getByTestId('signout-submit').click();
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await expect(page.getByTestId('signin-csrf')).toHaveValue(/.+/);
        expect(await page.content()).not.toContain(name);

        // The status late: nothing of the account is drawn while it is asked.
        await page.route('/auth/status', async function (route) {
            await new Promise(v => setTimeout(v, 500));
            await route.continue();
        });
        await page.goBack();
        expect(await page.content()).not.toContain(name);
        await expect(page.getByTestId('signin-view')).toBeVisible();
    });

    test('of an account just removed the page holds nothing', async function ({page}) {
        const name = `back${random_uid_user_identity()}`.toLowerCase();
        await sign_up(page, name);
        await page.goto('/auth/profile');
        await expect(page.locator('#p-uid')).toHaveText(name);

        // The removal asks for the password first, then goes once more.
        await page.getByTestId('profile-remove-confirm').fill('DELETE');
        await page.getByTestId('profile-remove-account').click();
        await page.getByTestId('confirm-password').fill('pass1234');
        await page.getByTestId('confirm-password-submit').click();
        await page.waitForURL(v => v.pathname === '/auth/profile');
        await expect(page.locator('#p-uid')).toHaveText(name);
        await page.getByTestId('profile-remove-confirm').fill('DELETE');
        await page.getByTestId('profile-remove-account').click();
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await expect(page.getByTestId('signin-csrf')).toHaveValue(/.+/);
        expect(await page.content()).not.toContain(name);
    });

});

// The tokens are off on the test server: its status with them on, and the
// answer to one made.
async function status_with_tokens_on(route)
{
    const response = await route.fetch();
    const status = await response.json();
    status.actions.can_manage_personal_access_tokens = true;
    status.personal_access_tokens = [];
    await route.fulfill({response, json: status});
}

async function token_made(route)
{
    if (route.request().method() !== 'POST') {
        await route.fallback();
        return;
    }
    await route.fulfill({json: {token: TOKEN}});
}

async function sign_up(page, username)
{
    await page.goto('/auth/sign-up');
    await expect(page.getByTestId('signup-view')).toBeVisible();
    await page.locator('#su-user').fill(username);
    await page.locator('#su-pass').fill('pass1234');
    await page.locator('#su-pass2').fill('pass1234');
    await page.locator('#su-submit').click();
    await page.waitForURL(v => v.pathname !== '/auth/sign-up');
}

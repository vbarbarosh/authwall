const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

const TOKEN = 'awp_7Hk2Qm9xVb4Tn8RcLw3Zs6YdFg1Jp5Ka';

// A new token is shown once: what its two Copy buttons give is pasted into a
// field and read there, as a person would.
test.describe('a new token is copied', function () {

    const BUTTONS = [
        {name: 'Copy token', told: 'Token copied', text: TOKEN},
        {name: 'Copy snippet', told: 'Snippet copied', text: `curl -H 'Authorization: Bearer ${TOKEN}' http://localhost:3000/auth/status`},
    ];

    for (const {name, told, text} of BUTTONS) {
        test(`${name}: what is pasted is what was shown`, async function ({page, context, browserName}) {
            // Chrome gives the clipboard to the page in front, the test's
            // own Chromium asks; the other two know no such permission.
            if (browserName === 'chromium') {
                await context.grantPermissions(['clipboard-write']);
            }
            await token_create(page);
            await page.getByRole('button', {name}).click();
            await expect(page.locator('#pat-copy-feedback')).toHaveText(told);

            // The label takes 100 characters, the command is longer.
            const label = page.locator('#pat-label');
            await label.evaluate(v => v.removeAttribute('maxlength'));
            await label.click();
            await page.keyboard.press('ControlOrMeta+V');
            await expect(label).toHaveValue(text);
        });
    }

    // A browser gives no clipboard to a page opened over plain http.
    for (const {name, what} of [{name: 'Copy token', what: 'token'}, {name: 'Copy snippet', what: 'snippet'}]) {
        test(`${name} with no clipboard says to select the ${what}`, async function ({page}) {
            await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {value: undefined}));
            await token_create(page);
            await page.getByRole('button', {name}).click();
            await expect(page.locator('#pat-copy-feedback')).toHaveText(`Copy failed: select the ${what} manually`);
        });
    }

});

// The tokens page with a token just made. The e2e server has tokens off: the
// status turns them on, and the token is the test's own.
async function token_create(page)
{
    await sign_up_with_primary(page);
    const status = await (await page.request.get('/auth/status')).json();
    status.actions.can_manage_personal_access_tokens = true;
    status.personal_access_tokens = [];
    await page.route(v => v.pathname === '/auth/status', v => v.fulfill({json: status}));
    await page.route(v => v.pathname === '/auth/personal-access-tokens', async function (route) {
        if (route.request().method() !== 'POST') {
            await route.fallback();
            return;
        }
        await route.fulfill({json: {token: TOKEN}});
    });
    await page.goto('/auth/personal-access-tokens');
    await page.locator('#pat-label').fill('My laptop');
    await page.getByRole('button', {name: 'Create token'}).click();
    await expect(page.locator('#pat-token')).toHaveText(TOKEN);
}

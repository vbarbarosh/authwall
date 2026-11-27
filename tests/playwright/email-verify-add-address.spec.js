const {test, expect} = require('@playwright/test');

// The verify page of an account with no address asks for one: a username
// sign-up has nothing the "Send verification email" button could send to.
// The e2e server runs with confirmation off, so the account here is not held:
// the page is the same, and adding asks "confirm it is you" first, as the
// profile does. The held account's way through is
// tests/api/stories/an_account_with_no_address_adds_one_at_verify.test.js.
test.describe('the verify page of an account with no address', function () {

    async function sign_up(page, fields) {
        const username = `ev${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const status = await (await page.request.get('/auth/status')).json();
        await page.request.post('/auth/sign-up', {form: {username, password: 'pass1234', password_confirm: 'pass1234', ...fields, _csrf: status.csrf_token}});
        return username;
    }

    for (const width of [320, 760]) {
        test(`${width}px: it asks for an address, and the form holds a long one`, async function ({page}) {
            await page.setViewportSize({width, height: 800});
            await sign_up(page, {});
            await page.goto('/auth/email-verify');
            await expect(page.locator('#preloader')).toHaveCount(0);

            const view = page.locator('[data-view="email-verify-req"]');
            await expect(view.locator('h1:visible')).toHaveText('Add your email');
            await expect(page.locator('#ev-submit')).toBeHidden();
            await expect(page.getByTestId('email-verify-add-email')).toBeVisible();

            await page.getByTestId('email-verify-add-submit').click();
            await expect(page.locator('#ev-error-msg')).toHaveText('Please enter your email address.');

            await page.getByTestId('email-verify-add-email').fill(`${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.example.com`);
            const card = await view.locator('.card').boundingBox();
            const field = await page.getByTestId('email-verify-add-email').boundingBox();
            const error = await page.locator('#ev-error').boundingBox();
            const button = await page.getByTestId('email-verify-add-submit').boundingBox();
            expect(field.x + field.width).toBeLessThanOrEqual(card.x + card.width);
            expect(error.y).toBeGreaterThanOrEqual(field.y + field.height);
            expect(button.y).toBeGreaterThanOrEqual(error.y + error.height);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        });
    }

    test('adding an address, not held, asks "confirm it is you" first', async function ({page}) {
        await sign_up(page, {});
        await page.goto('/auth/email-verify');
        await page.getByTestId('email-verify-add-email').fill(`ev${Date.now().toString(36)}@authwall.test`);
        await page.getByTestId('email-verify-add-submit').click();
        await page.waitForURL(v => v.pathname === '/auth/confirm');
    });

    test('an account with an address to confirm sees the page as before', async function ({page}) {
        await sign_up(page, {email: `ev${Date.now().toString(36)}@authwall.test`});
        await page.goto('/auth/email-verify');
        await expect(page.locator('[data-view="email-verify-req"] h1:visible')).toHaveText('Verify your email');
        await expect(page.locator('#ev-submit')).toBeVisible();
        await expect(page.getByTestId('email-verify-add-email')).toBeHidden();
    });

});

const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// The confirm page names the address its proof will approve (AW-139). See
// tests/api/stories/confirmation_covers_what_the_request_carries.md.
test.describe('the confirm page names what waits', function () {

    // Opens the confirm page with the given action waiting.
    async function open_confirm_page(page, confirmation) {
        await page.unroute('**/auth/status');
        await page.route('**/auth/status', async function (route) {
            const response = await route.fetch();
            const status = await response.json();
            const waiting = {uid: 'shown', next: '/auth/profile', asked_at: new Date().toJSON(), ...confirmation};
            await route.fulfill({response, json: {...status, confirmation: waiting}});
        });
        await page.goto('/auth/confirm');
    }

    test('the address as it was typed, and the general words when the action names none', async function ({page}) {
        await sign_up_with_primary(page);
        const reason = page.getByTestId('confirm-reason');

        await open_confirm_page(page, {reason: 'email_add', email: 'Ann@Authwall.test'});
        await expect(reason).toHaveText('Adding Ann@Authwall.test needs the owner: confirm it is you, then add it again');
        await open_confirm_page(page, {reason: 'email_change', email: 'Ann@Authwall.test'});
        await expect(reason).toHaveText('Your account has no verified primary address to approve the change to Ann@Authwall.test: confirm it is you to continue');
        await open_confirm_page(page, {reason: 'email_add'});
        await expect(reason).toHaveText('Adding an email address needs the owner: confirm it is you, then add it again');
        await open_confirm_page(page, {reason: 'email_change'});
        await expect(reason).toHaveText('Your account has no verified primary address to approve an email change: confirm it is you to continue');
    });

    test('an address of 254 letters, and one that reads as markup, stay inside the card at 320 px', async function ({page}) {
        await page.setViewportSize({width: 320, height: 700});
        await sign_up_with_primary(page);
        const reason = page.getByTestId('confirm-reason');

        for (const email of [`${'w'.repeat(240)}@authwall.test`, '<img src=x onerror=alert(1)>$&{provider}@authwall.test']) {
            await open_confirm_page(page, {reason: 'email_add', email});
            await expect(reason).toHaveText(`Adding ${email} needs the owner: confirm it is you, then add it again`);
            // Its text is no wider than the line it has, and the page does not scroll sideways.
            const widths = await reason.evaluate(v => ({text_fits: v.scrollWidth <= v.clientWidth, page: document.documentElement.scrollWidth}));
            expect(widths).toEqual({text_fits: true, page: 320});
        }
    });

    // tests/api/stories/password_alone_connects_no_account.md
    test('a connect the password does not confirm asks for the code alone, at 320 px too', async function ({page}) {
        const {email} = await sign_up_with_primary(page, {is_code_mailed: true});
        const github = {reason: 'provider_connect', provider: 'oauth_github', provider_emails: [`${'w'.repeat(240)}@home.test`]};

        await open_confirm_page(page, github);
        await expect(page.getByTestId('confirm-code-submit')).toBeVisible();
        await expect(page.getByTestId('confirm-password')).toBeVisible();

        for (const width of [1280, 320]) {
            await page.setViewportSize({width, height: 700});
            await open_confirm_page(page, {...github, is_password_refused: true});
            await expect(page.getByTestId('confirm-reason')).toHaveText(`The GitHub account you are connecting (${github.provider_emails[0]}) does not use your primary address (${email}): confirm it is you to connect it`);
            await expect(page.getByTestId('confirm-code-submit')).toBeVisible();
            await expect(page.getByTestId('confirm-password')).toBeHidden();
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        }
    });

    // confirmation_approves_the_action_shown.md: a proof goes with the
    // ask the page shows, so it shows the ask before one can be typed.
    test('as it opens: on a slow line, a password typed at once confirms it', async function ({page}) {
        const {email} = await sign_up_with_primary(page, {primary: false});
        await page.goto('/auth/email-change/request');
        await expect(page.locator('body')).not.toHaveClass(/loading/);
        // Slow from here on: a status on its way as the change is asked
        // for would draw what waits before the confirm page opens.
        await page.route('**/auth/status', async function (route) {
            await new Promise(v => setTimeout(v, 1000));
            await route.continue();
        });
        await page.getByTestId('email-change-email').fill(`new-${email}`);
        await page.getByTestId('email-change-submit').click();

        await expect(page.getByTestId('confirm-view')).toBeVisible();
        expect(await page.getByTestId('confirm-reason').textContent()).toBe(`Your account has no verified primary address to approve the change to new-${email}: confirm it is you to continue`);
        await page.getByTestId('confirm-password').fill('pass1234');
        await page.getByTestId('confirm-password-submit').click();
        await page.waitForURL(v => v.pathname === '/auth/email-change/request');
    });

});

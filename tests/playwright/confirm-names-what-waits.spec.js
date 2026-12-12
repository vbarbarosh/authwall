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

});

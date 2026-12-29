const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// The words above a field lead to it, for a finger that misses the field and
// for one who points by voice. "Verification code" led to a field that is
// hidden where the code is typed in boxes.
test.describe('a click on a label goes to its field', function () {

    test('in every view, the first of the boxes where a code has them', async function ({page}) {
        await sign_up_with_primary(page, {primary: false});
        await page.goto('/auth/email-verify/sent');
        await expect(page.locator('#preloader')).toHaveCount(0);
        const views = await page.evaluate(() => Array.from(document.querySelectorAll('[data-view]')).map(v => v.dataset.view));
        const labels_clicked = [];
        for (const view of views) {
            await page.evaluate(v => window.view_show(v, true, true), view);
            await expect(page.locator(`[data-view="${view}"]`)).toBeVisible();
            for (const label of await page.locator(`[data-view="${view}"] label:visible`).all()) {
                await label.click();
                labels_clicked.push(await label.textContent());
                expect(await label.evaluate(is_its_field_focused), `${view}: ${labels_clicked.at(-1)}`).toBe(true);
            }
        }
        expect(labels_clicked).toContain('Verification code');
    });

    test('the one field of a code too long for boxes', async function ({page}) {
        await sign_up_with_primary(page, {primary: false});
        await page.route(v => v.pathname === '/auth/status', async function (route) {
            const response = await route.fetch();
            const status = await response.json();
            status.flows.confirm_email.code_length = 10;
            await route.fulfill({response, json: status});
        });
        await page.goto('/auth/email-verify/sent');
        await expect(page.locator('#preloader')).toHaveCount(0);
        await page.locator('#ev-code-label').click();
        await expect(page.locator('#ev-code')).toBeFocused();
    });

});

function is_its_field_focused(label)
{
    return (document.activeElement === label.control) && (label.control.getClientRects().length > 0);
}

const {test, expect} = require('@playwright/test');

// On a phone the sidebar is a drawer over the page, a dialog while it is
// open: the menu button opens it, the page behind cannot be reached, Tab and
// Shift+Tab go round its links, and Escape or the dimmed page closes it,
// the focus back on the menu button.
const DOCS = 'http://127.0.0.1:3100';

test.describe('the docs drawer on a phone', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
        await page.setViewportSize({width: 320, height: 640});
        await page.goto(`${DOCS}/config.html`);
    });

    test('the menu button opens it as a dialog, the page behind out of reach', async function ({page}) {
        const toggle = page.locator('.menu-toggle');
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(toggle).toHaveAttribute('aria-controls', 'sidebar');
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByRole('dialog', {name: 'Documentation navigation'})).toBeVisible();
        await expect(page.locator('.sidebar')).toHaveAttribute('aria-modal', 'true');
        await expect(page.locator('.sidebar .nav-link.is-active')).toBeFocused();
        for (const selector of ['.site-header', '.content']) {
            await expect(page.locator(selector)).toHaveJSProperty('inert', true);
        }
    });

    test('Tab and Shift+Tab go round the drawer and never leave it', async function ({page}) {
        await page.click('.menu-toggle');
        const count = await page.evaluate(() => Array.from(document.querySelectorAll('.sidebar a[href], .sidebar summary')).filter(v => v.checkVisibility()).length);
        for (const key of ['Tab', 'Shift+Tab']) {
            const seen = new Set();
            for (let i = 0; i < count + 3; i++) {
                await page.keyboard.press(key);
                const where = await page.evaluate(() => [document.activeElement.closest('.sidebar') !== null, document.activeElement.outerHTML.slice(0, 80)]);
                expect(where[0], where[1]).toBe(true);
                seen.add(where[1]);
            }
            expect(seen.size).toBe(count);
        }
    });

    test('Escape closes it and the focus goes back to the menu button', async function ({page}) {
        await page.click('.menu-toggle');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Escape');
        await expect_closed(page);
    });

    test('a tap on the dimmed page closes it and the focus goes back to the menu button', async function ({page}) {
        await page.click('.menu-toggle');
        await page.mouse.click(310, 600);
        await expect_closed(page);
    });

    test('widened past a tablet, the page closes it: the sidebar is a column again', async function ({page}) {
        await page.click('.menu-toggle');
        await page.setViewportSize({width: 1280, height: 640});
        await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('.content')).toHaveJSProperty('inert', false);
        await expect(page.locator('.sidebar')).not.toHaveAttribute('role', 'dialog');
        await page.locator('.content a').first().focus();
        await expect(page.locator('.content a').first()).toBeFocused();
    });
});

async function expect_closed(page)
{
    await expect(page.locator('.menu-toggle')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.menu-toggle')).toBeFocused();
    await expect(page.locator('.sidebar')).toBeHidden();
    await expect(page.locator('.sidebar')).not.toHaveAttribute('aria-modal', 'true');
    for (const selector of ['.site-header', '.content']) {
        await expect(page.locator(selector)).toHaveJSProperty('inert', false);
    }
}

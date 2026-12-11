const {test, expect} = require('@playwright/test');

// The Reference menu of the docs' top bar: its button says whether its
// pages show and which list they are (aria-expanded, aria-controls). Enter,
// Space or a click shows them; Escape, a click outside or the focus leaving
// hides them. The mouse resting on it shows them until it leaves.
const DOCS = 'http://127.0.0.1:3100';

test.describe('the docs top bar menu', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
        await page.setViewportSize({width: 1280, height: 720});
        await page.goto(`${DOCS}/getting-started.html`);
    });

    test('Enter opens it, Tab goes into its pages, Escape closes it back on the button', async function ({page}) {
        const button = page.getByRole('button', {name: 'Reference'});
        const list = page.locator(`#${await button.getAttribute('aria-controls')}`);
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(list).toBeHidden();
        await button.focus();
        await expect(list).toBeHidden();
        await page.keyboard.press('Enter');
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await expect(list).toBeVisible();
        await page.keyboard.press('Tab');
        await expect(list.getByRole('link', {name: 'Configuration'})).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(list).toBeHidden();
        await expect(button).toBeFocused();
    });

    test('the focus leaving it closes it', async function ({page}) {
        const button = page.getByRole('button', {name: 'Reference'});
        await button.focus();
        await page.keyboard.press('Space');
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        const count = await page.locator('.top-nav-flyout .top-nav-item').count();
        for (let i = 0; i <= count; i++) {
            await page.keyboard.press('Tab');
        }
        await expect(page.locator('.top-nav').getByRole('link', {name: 'Changelog'})).toBeFocused();
        await expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    test('a click opens it and a click outside closes it', async function ({page}) {
        const button = page.getByRole('button', {name: 'Reference'});
        await button.click();
        await page.mouse.move(640, 600);
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('.top-nav-flyout')).toBeVisible();
        await page.mouse.click(640, 600);
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('.top-nav-flyout')).toBeHidden();
    });

    test('the mouse resting on it shows its pages until it leaves', async function ({page}) {
        const button = page.getByRole('button', {name: 'Reference'});
        await button.hover();
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await page.locator('.top-nav-flyout').getByRole('link', {name: 'Errors'}).hover();
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await page.mouse.move(640, 600);
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('.top-nav-flyout')).toBeHidden();
    });
});

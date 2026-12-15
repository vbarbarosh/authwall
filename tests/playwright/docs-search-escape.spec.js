const {test, expect} = require('@playwright/test');

// A character typed on a link starts a search (UIM-11); Escape there empties
// the search and takes the focus back to the link it was typed on, so a key
// pressed by mistake costs one key more. A search entered any other way,
// a click or Ctrl+K, is left as before: Escape takes the focus out of it.
const DOCS = 'http://127.0.0.1:3100';

for (const mode of [{name: 'classic', page: 'config.html'}, {name: 'single page', page: 'single/index.html'}]) {
    test.describe(`docs search, Escape (${mode.name})`, function () {

        test.beforeEach(async function ({page}) {
            // Mermaid renders from a CDN after load and re-flows the page.
            await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
            await page.goto(`${DOCS}/${mode.page}`);
        });

        test('Escape after a word typed on a link goes back to the link', async function ({page}) {
            const link = page.locator('.sidebar a.nav-link:visible').nth(1);
            await link.focus();
            await page.keyboard.type('session');
            await expect(page.locator('.search-input')).toBeFocused();
            await page.keyboard.press('Escape');
            await expect(link).toBeFocused();
            await expect(page.locator('.search-input')).toHaveValue('');
            await expect(page.locator('mark.search-hit')).toHaveCount(0);
        });

        test('Escape in a search clicked into leaves it, to no link typed on before', async function ({page}) {
            const link = page.locator('.sidebar a.nav-link:visible').nth(1);
            await link.focus();
            await page.keyboard.type('s');
            await page.keyboard.press('Escape');
            await expect(link).toBeFocused();
            await page.click('.search-input');
            await page.keyboard.type('session');
            await page.keyboard.press('Escape');
            await expect(page.locator('.search-input')).not.toBeFocused();
            await expect(link).not.toBeFocused();
        });

        test('Escape after Ctrl+K leaves the search, as before', async function ({page}) {
            const link = page.locator('.sidebar a.nav-link:visible').nth(1);
            await link.focus();
            await page.keyboard.press('Control+k');
            await expect(page.locator('.search-input')).toBeFocused();
            await page.keyboard.type('session');
            await page.keyboard.press('Escape');
            await expect(page.locator('.search-input')).not.toBeFocused();
            await expect(link).not.toBeFocused();
        });
    });
}

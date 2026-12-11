const {test, expect} = require('@playwright/test');

// The search box's ✕ shows only while there is something to clear: words in
// the box, or words highlighted on the page. Whatever the page marks hidden
// stays out of sight, whatever its class says of its display.
const DOCS = 'http://127.0.0.1:3100';

const modes = [
    {name: 'classic', url: `${DOCS}/config.html`},
    {name: 'single-page', url: `${DOCS}/single/index.html`},
];

for (const mode of modes) {
    test.describe(`the search box's ✕ (${mode.name})`, function () {

        test.beforeEach(async function ({page}) {
            // Mermaid renders from a CDN after load and re-flows the page.
            await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
            await page.goto(mode.url);
        });

        test('an empty box has no ✕; words in it bring it, and it clears them', async function ({page}) {
            const clear = page.locator('.search-clear');
            await expect(clear).toBeHidden();
            await page.click('.search-input');
            await page.keyboard.type('sess');
            await expect(clear).toBeVisible();
            await clear.click();
            await expect(page.locator('.search-input')).toHaveValue('');
            await expect(clear).toBeHidden();
        });

        test('what the page hides is not shown, before a search and during one', async function ({page}) {
            expect(await page.evaluate(hidden_shown)).toEqual([]);
            await page.click('.search-input');
            await page.keyboard.type('sess');
            expect(await page.evaluate(hidden_shown)).toEqual([]);
            await page.keyboard.type('zzqqzz');
            expect(await page.evaluate(hidden_shown)).toEqual([]);
        });
    });
}

// The elements marked hidden that still take up room on the page.
function hidden_shown()
{
    const elements = Array.from(document.querySelectorAll('[hidden]'));
    return elements.filter(v => getComputedStyle(v).display !== 'none').map(v => v.className || v.tagName);
}

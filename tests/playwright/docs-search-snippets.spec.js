const {test, expect} = require('@playwright/test');

// A search result shows the page's words as the page shows them: `&&` and
// `<PROVIDER>` in code are `&&` and `<PROVIDER>`, never the escapes the
// HTML holds them in. And a page's text never becomes markup in a result:
// `<img src=x onerror=…>` written in a page is shown, not run.
const DOCS = 'http://127.0.0.1:3100';

// What the build writes for a heading and a paragraph with tags written as
// code, `<b>` and an `<img>` whose onerror would run, and an ampersand.
const INDEX_WITH_TAGS = [{
    page: 'config.html',
    title: 'Configuration',
    heading: 'The <b>bold</b> tag',
    anchor: 'server',
    text: 'The <b>bold</b> tag. Write <img src=x onerror="window.pwned = 1"> as code. Q&A: ampersands & more.',
}];

test.describe('docs search results (classic)', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
    });

    test('a result shows & in code as &', async function ({page}) {
        await page.goto(`${DOCS}/config.html`);
        await page.click('.search-input');
        await page.keyboard.type('sudo chown');
        const snippet = page.locator('.search-result-snippet').first();
        await expect(snippet).toContainText('&& sudo chown');
        await expect(snippet).not.toContainText('&#x');
    });

    test('a result shows a word in angle brackets as written', async function ({page}) {
        await page.goto(`${DOCS}/config.html`);
        await page.click('.search-input');
        await page.keyboard.type('AUTHWALL_<PROVIDER>_CLIENT_ID');
        const snippet = page.locator('.search-result-snippet').first();
        await expect(snippet).toContainText('AUTHWALL_<PROVIDER>_CLIENT_ID');
        await expect(page.locator('.search-results provider')).toHaveCount(0);
    });

    test('a page\'s tags are shown in a result, never made', async function ({page}) {
        await page.route('**/static/search-index.json', v => v.fulfill({json: INDEX_WITH_TAGS}));
        await page.goto(`${DOCS}/config.html`);
        await page.click('.search-input');
        await page.keyboard.type('onerror');
        const result = page.locator('.search-result').first();
        await expect(result.locator('.search-result-crumb')).toContainText('The <b>bold</b> tag');
        await expect(result.locator('.search-result-snippet')).toContainText('Write <img src=x onerror="window.pwned = 1"> as code.');
        await expect(page.locator('.search-results img, .search-results b')).toHaveCount(0);
        await page.waitForTimeout(200);
        expect(await page.evaluate(() => window.pwned)).toBeUndefined();
    });

    test('a search for the letters of an escape shows the text as it is', async function ({page}) {
        await page.route('**/static/search-index.json', v => v.fulfill({json: INDEX_WITH_TAGS}));
        await page.goto(`${DOCS}/config.html`);
        await page.click('.search-input');
        await page.keyboard.type('amp');
        const snippet = page.locator('.search-result-snippet').first();
        await expect(snippet).toContainText('Q&A: ampersands & more.');
        await expect(snippet.locator('mark')).toHaveText(['amp']);
    });

    test('a search in the address is shown, never made', async function ({page}) {
        await page.goto(`${DOCS}/config.html?q=${encodeURIComponent('<img src=x onerror="window.pwned = 1">')}`);
        await expect(page.locator('.search-input')).toHaveValue('<img src=x onerror="window.pwned = 1">');
        await expect(page.locator('.content img[src="x"]')).toHaveCount(0);
        await page.waitForTimeout(200);
        expect(await page.evaluate(() => window.pwned)).toBeUndefined();
    });
});

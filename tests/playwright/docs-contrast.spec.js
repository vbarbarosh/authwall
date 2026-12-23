const contrast_failures_of = require('./contrast_failures_of');
const {test, expect} = require('@playwright/test');

// Every text of the docs reads at 4.5 to 1 against what is behind it, 3 to 1
// when large; the chevrons and the bullets at 3 to 1 (WCAG 1.4.3, 1.4.11). In
// both themes, on the pages that hold each kind of text: tables, code and
// its words' colours, callouts, numbered lists; and in the search's results,
// the chosen row too.
const DOCS = 'http://127.0.0.1:3100';
const PAGE_FILES = ['config.html', 'overview.html', 'getting-started.html'];
const MARKS = [
    {selector: '.content ol > li', pseudo: '::marker', property: 'color', ratio: 4.5},
    {selector: '.content li:not(ol > li)', pseudo: '::marker', property: 'color', ratio: 3},
    {selector: '.sidebar svg.icon-chevron', pseudo: null, property: 'color', ratio: 3},
];

test.describe('the docs read in both themes', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
    });

    for (const theme of ['light', 'dark']) {
        test(`${theme}: every text of a page reads against its background`, async function ({page}) {
            await page_set_theme(page, theme);
            for (const page_file of PAGE_FILES) {
                await page.goto(`${DOCS}/${page_file}`);
                expect(await page.evaluate(contrast_failures_of, {marks: MARKS}), page_file).toEqual([]);
            }
        });

        test(`${theme}: the search's results read, the chosen row too`, async function ({page}) {
            await page_set_theme(page, theme);
            await page.goto(`${DOCS}/config.html`);
            await page.click('.search-input');
            await page.keyboard.type('session');
            await expect(page.locator('.search-result.is-active .search-crumb')).toBeVisible();
            expect(await page.evaluate(contrast_failures_of, {scope: '.search-results'})).toEqual([]);
        });
    }
});

// The theme the page opens in, as a reader's choice kept from a visit before.
async function page_set_theme(page, theme)
{
    await page.addInitScript(v => localStorage.setItem('authwall-docs-theme', v), theme);
}

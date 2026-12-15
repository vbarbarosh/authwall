const {test, expect} = require('@playwright/test');

// What a screen reader is told of the docs' search and Copy: the box is a
// combobox whose list holds the results, the row the arrows chose is the one
// it reads; and a status line says how many results a search found, that it
// found none, and that Copy copied. The status line speaks once typing
// stops, and says nothing once the box is cleared.
const DOCS = 'http://127.0.0.1:3100';

test.describe('the docs search and Copy, as a screen reader hears them', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
    });

    test('the box names its list and the chosen row; the arrows move it', async function ({page}) {
        await page.goto(`${DOCS}/config.html`);
        const input = page.locator('.search-input');
        await input.click();
        await page.keyboard.type('session');
        await expect(input).toHaveAttribute('role', 'combobox');
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        await expect(input).toHaveAttribute('aria-controls', 'search-results');
        await expect(page.locator('#search-results')).toHaveAttribute('role', 'listbox');
        await expect(input).toHaveAttribute('aria-activedescendant', 'search-option-0');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        await expect(input).toHaveAttribute('aria-activedescendant', 'search-option-2');
        await expect(page.locator('[role=option][aria-selected=true]')).toHaveAttribute('id', 'search-option-2');
        await expect(page.locator('[role=option][aria-selected=true]')).toHaveCount(1);
        await page.keyboard.press('Escape');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(input).not.toHaveAttribute('aria-activedescendant');
    });

    test('a search with more results than shown says both counts', async function ({page}) {
        await page.goto(`${DOCS}/config.html`);
        await page.click('.search-input');
        await page.keyboard.type('session');
        await expect(page.getByRole('status')).toHaveText(/^\d+ results, the first 40 shown$/);
        const status_text = await page.getByRole('status').textContent();
        expect(Number(status_text.split(' ')[0])).toBeGreaterThan(40);
    });

    test('a search with one result says one, in the singular', async function ({page}) {
        await page.goto(`${DOCS}/config.html`);
        await page.click('.search-input');
        await page.keyboard.type('caddy:alpine');
        await expect(page.locator('.search-result')).not.toHaveCount(0);
        const shown_count = await page.locator('.search-result').count();
        await expect(page.getByRole('status')).toHaveText((shown_count === 1) ? '1 result' : `${shown_count} results`);
    });

    test('a search with no result says so, and the list is gone', async function ({page}) {
        await page.goto(`${DOCS}/config.html`);
        const input = page.locator('.search-input');
        await input.click();
        await page.keyboard.type('qqqzzzxxx');
        await expect(page.getByRole('status')).toHaveText('No matches');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('[role=listbox]')).toHaveCount(0);
    });

    test('the box cleared, the status says nothing', async function ({page}) {
        await page.goto(`${DOCS}/config.html`);
        await page.click('.search-input');
        await page.keyboard.type('s');
        await expect(page.getByRole('status')).not.toHaveText('');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('status')).toHaveText('');
    });

    test('words typed fast are counted once, for the words in the box', async function ({page}) {
        await page.goto(`${DOCS}/config.html`);
        await page.click('.search-input');
        await page.evaluate(function () {
            window.status_texts = [];
            const status_element = document.querySelector('[role=status]');
            new MutationObserver(() => window.status_texts.push(status_element.textContent)).observe(status_element, {childList: true, characterData: true, subtree: true});
        });
        await page.keyboard.type('qqqzz');
        await expect(page.getByRole('status')).toHaveText('No matches');
        expect(await page.evaluate(() => window.status_texts)).toEqual(['No matches']);
    });

    test('the single page says how many sections match', async function ({page}) {
        await page.goto(`${DOCS}/single/index.html`);
        await page.click('.search-input');
        await page.keyboard.type('session');
        await expect(page.getByRole('status')).toHaveText(/^\d+ sections match$/);
        await page.keyboard.type('qqqzzzxxx');
        await expect(page.getByRole('status')).toHaveText('No sections match your search.');
    });

    test('Copy says it copied', async function ({page}) {
        await page.addInitScript(function () {
            Object.defineProperty(navigator, 'clipboard', {value: {writeText: () => Promise.resolve()}, configurable: true});
        });
        await page.goto(`${DOCS}/getting-started.html`);
        await page.locator('.code-copy').first().focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('status')).toHaveText('Copied to the clipboard');
    });

    test('Copy says when it failed', async function ({page}) {
        await page.addInitScript(function () {
            Object.defineProperty(navigator, 'clipboard', {value: {writeText: () => Promise.reject(new Error('denied'))}, configurable: true});
        });
        await page.goto(`${DOCS}/getting-started.html`);
        await page.locator('.code-copy').first().focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('status')).toHaveText('Copy failed');
    });
});

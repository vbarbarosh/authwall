const {test, expect} = require('@playwright/test');

// A search on the single page leaves the sections that hold the words, and
// their links in the sidebar. Two settings lost theirs: an anchor of the
// heading's own id stood in the section above, and that one was hidden.
const DOCS = 'http://127.0.0.1:3100';

test('a setting searched for keeps its link in the sidebar', async function ({page}) {
    // Mermaid renders from a CDN after load and re-flows the page.
    await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
    await page.goto(`${DOCS}/single/index.html`);
    const links = page.locator('.sidebar a.nav-link').filter({hasText: /^\s*AUTHWALL_[A-Z0-9_]+\s*$/});
    const names = (await links.allTextContents()).map(v => v.trim());
    expect(names).toContain('AUTHWALL_WEBSOCKETS');

    const names_lost = [];
    for (const name of names) {
        await page.locator('.search-input').fill(name);
        await expect(page.locator('.doc-section:not([hidden]) mark').first()).toHaveText(name, {ignoreCase: true});
        if (!await links.filter({hasText: new RegExp(`^\\s*${name}\\s*$`)}).first().isVisible()) {
            names_lost.push(name);
        }
    }
    expect(names_lost).toEqual([]);
});

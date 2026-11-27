const fs = require('fs');
const path = require('path');
const {test, expect} = require('@playwright/test');

// No docs page scrolls sideways on a phone or a tablet: a heading or a
// paragraph with a word longer than the column, a setting's name or a URL in
// code, breaks it inside the column. A table keeps its words whole and
// scrolls on its own (UI-21).
const DOCS = 'http://127.0.0.1:3100';
const DOCS_ROOT = path.resolve(__dirname, '../../build/docs');

test.describe('the docs on a narrow screen', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
    });

    for (const width of [375, 761]) {
        test(`${width}px: no page is wider than the window`, async function ({page}) {
            await page.setViewportSize({width, height: 700});
            const names = fs.readdirSync(DOCS_ROOT).filter(v => v.endsWith('.html'));
            expect(names).toContain('config.html');
            for (const name of names) {
                await page.goto(`${DOCS}/${name}`);
                const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
                expect(sizes[0], name).toBeLessThanOrEqual(sizes[1]);
            }
        });
    }

    test('375px: a table keeps its words whole and scrolls on its own', async function ({page}) {
        await page.setViewportSize({width: 375, height: 700});
        await page.goto(`${DOCS}/config.html`);
        const table = await page.evaluate(function () {
            const el = document.querySelector('.content table');
            // A code with no space and no hyphen, where a line may break, is one
            // word: broken mid-word, it would take two lines.
            const words = Array.from(el.querySelectorAll('td code')).filter(v => !/[\s-]/.test(v.textContent));
            return {scrolls: el.scrollWidth > el.clientWidth, words: words.length > 0, broken: words.filter(v => v.getClientRects().length > 1).map(v => v.textContent)};
        });
        expect(table).toEqual({scrolls: true, words: true, broken: []});
    });

});

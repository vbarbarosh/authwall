const fs = require('fs');
const path = require('path');
const {test, expect} = require('@playwright/test');

// A table wider than a phone scrolls in a box of its own, and the keyboard
// reaches it in every browser: Tab stops on the box (WebKit makes no Tab
// stop of a box that scrolls by itself), the arrow keys scroll it, and a
// screen reader names it by the heading above the table.
const DOCS = 'http://127.0.0.1:3100';
const DOCS_ROOT = path.resolve(__dirname, '../../build/docs');

test.describe('the docs tables from the keyboard', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
    });

    test('every table stands in a box Tab reaches, named by its heading', async function ({page}) {
        let table_count = 0;

        const page_files = fs.readdirSync(DOCS_ROOT).filter(v => v.endsWith('.html')).concat(['single/index.html']);
        for (const page_file of page_files) {
            await page.goto(`${DOCS}/${page_file}`);
            const table_boxes = await page.evaluate(table_boxes_of_page);
            for (const table_box of table_boxes) {
                expect(table_box, page_file).toEqual(['table-scroll', 'region', '0', true]);
            }
            table_count += table_boxes.length;
        }
        expect(table_count).toBeGreaterThan(10);
    });

    for (const page_file of ['config.html', 'errors.html']) {
        test(`320px, ${page_file}: Tab reaches a wide table and the arrows scroll it`, async function ({page, browserName}) {
            await page.setViewportSize({width: 320, height: 700});
            await page.goto(`${DOCS}/${page_file}`);
            const table_box = page.locator('.content .table-scroll').first();
            const heading_text = await table_box.getAttribute('aria-label');
            expect(heading_text.length).toBeGreaterThan(0);
            expect(await table_box.evaluate(v => v.scrollWidth > v.clientWidth)).toBe(true);
            // From the heading above the table: what comes between it and
            // the table is passed by Tab, links too (Option+Tab in WebKit).
            await page.locator('.content :is(h2, h3)', {hasText: heading_text}).first().focus();
            const tab_key = (browserName === 'webkit') ? 'Alt+Tab' : 'Tab';
            for (let i = 0; (i < 30) && !(await table_box.evaluate(v => v === document.activeElement)); i++) {
                await page.keyboard.press(tab_key);
            }
            await expect(table_box).toBeFocused();
            await expect(page.getByRole('region', {name: heading_text}).first()).toBeFocused();
            for (let i = 0; i < 5; i++) {
                await page.keyboard.press('ArrowRight');
            }
            await expect.poll(() => table_box.evaluate(v => v.scrollLeft)).toBeGreaterThan(0);
        });
    }
});

// The box each table of the page stands in: its class, role, tabindex and
// whether it has a name.
function table_boxes_of_page()
{
    return Array.from(document.querySelectorAll('.content table'), function (table) {
        const table_box = table.parentElement;
        return [table_box.className, table_box.getAttribute('role'), table_box.getAttribute('tabindex'), Boolean(table_box.getAttribute('aria-label'))];
    });
}

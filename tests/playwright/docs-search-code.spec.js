const {test, expect} = require('@playwright/test');

// A search for code as it is written finds it and marks it, in the results,
// on the page a result opens and on the single page: `image: caddy:alpine`,
// where shiki makes each word of the line a <span> of its own, and
// `$remote_addr`, whose `$` stands where an anchor could. `^` and `!` before
// a term and `$` after it are the search's anchors; anywhere else they are
// characters of the term.
const DOCS = 'http://127.0.0.1:3100';
const TERMS = ['image: caddy:alpine', '$remote_addr'];

test.describe('docs search for code as written', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
    });

    for (const term of TERMS) {
        test(`classic: ${term} is found, and marked in the result`, async function ({page}) {
            await page.goto(`${DOCS}/config.html`);
            await page.click('.search-input');
            await page.keyboard.type(term);
            await expect(page.locator('.search-result').first()).toBeVisible();
            await expect(page.locator('.search-result-snippet mark').first()).toHaveText(term);
        });

        test(`the page a result opens marks ${term} in its code, as one band`, async function ({page}) {
            await page.goto(`${DOCS}/recipes.html?q=${encodeURIComponent(term)}`);
            expect(await page.evaluate(code_hits_from_marks)).toContainEqual({text: term, is_rounded_at_ends: true});
        });

        test(`single page: ${term} is found, and marked in its code`, async function ({page}) {
            await page.goto(`${DOCS}/single/index.html`);
            await page.click('.search-input');
            await page.keyboard.type(term);
            await expect(page.locator('.doc-section:not([hidden])').first()).toBeVisible();
            expect(await page.evaluate(code_hits_from_marks)).toContainEqual({text: term, is_rounded_at_ends: true});
        });
    }

    test('a $ before a term is a character of it, and after it an anchor', async function ({page}) {
        await page.goto(`${DOCS}/config.html`);
        await page.click('.search-input');
        await page.keyboard.type('remote_addr');
        await expect(page.locator('.search-result').first()).toBeVisible();
        const plain_count = await page.locator('.search-result').count();
        await page.locator('.search-input').fill('$remote_addr');
        await expect(page.locator('.search-result')).toHaveCount(plain_count);
        await page.locator('.search-input').fill('remote_addr$');
        await expect(page.getByText('No matches')).toBeVisible();
    });
});

// The hits marked in code blocks: a hit over several words is a mark in
// each, the first rounded on its left and the last on its right.
function code_hits_from_marks()
{
    let hit = null;

    const hits = [];
    for (const mark of document.querySelectorAll('pre mark.search-hit')) {
        if (!mark.classList.contains('search-hit-from-before')) {
            hit = {text: '', marks: []};
            hits.push(hit);
        }
        hit.text += mark.textContent;
        hit.marks.push(mark);
    }
    return hits.map(function (code_hit) {
        const first_mark_style = getComputedStyle(code_hit.marks[0]);
        const last_mark_style = getComputedStyle(code_hit.marks[code_hit.marks.length - 1]);
        return {text: code_hit.text, is_rounded_at_ends: (first_mark_style.borderTopLeftRadius !== '0px') && (last_mark_style.borderBottomRightRadius !== '0px')};
    });
}

const {test, expect} = require('@playwright/test');

// The docs search typed before its index has arrived: each letter typed
// asks for the index, and the answers come back in any order. Whichever
// comes last, the results shown are those of the words in the box; and
// none show once the box is cleared.
const DOCS = 'http://127.0.0.1:3100';

test.describe('the docs search before its index arrives', function () {

    test('the results are of the words in the box, the first answer arriving last', async function ({page}) {
        const answers = await answer_index_late(page, [900, 600, 300]);
        await page.goto(`${DOCS}/config.html`);
        await page.click('.search-input');
        await page.keyboard.type('ses');
        await expect.poll(() => answers.count).toBe(3);
        await expect(page.locator('.search-result-snippet mark').first()).toHaveText(/^ses$/i);
        expect(await page.evaluate(marks_shown)).toEqual(['ses']);
    });

    for (const way of ['Escape', 'the ✕']) {
        test(`cleared by ${way} before the index arrives, the box shows no results`, async function ({page}) {
            const answers = await answer_index_late(page, [600]);
            await page.goto(`${DOCS}/config.html`);
            await page.click('.search-input');
            await page.keyboard.type('s');
            if (way === 'Escape') {
                await page.keyboard.press('Escape');
            }
            else {
                await page.click('.search-clear');
            }
            await expect(page.locator('.search-input')).toHaveValue('');
            await expect.poll(() => answers.count).toBe(1);
            // An answer shows its results a frame after it arrives: the
            // results are looked for once they would have shown.
            await page.waitForTimeout(300);
            await expect(page.locator('.search-results')).toBeHidden();
        });
    }
});

// The index answered after the given delays, one a request, in the order
// asked; the count it returns says how many have been answered.
async function answer_index_late(page, delays)
{
    const out = {count: 0};
    await page.route('**/static/search-index.json', async function (route) {
        const delay = delays.shift() ?? 0;
        const response = await route.fetch();
        await new Promise(v => setTimeout(v, delay));
        await route.fulfill({response});
        out.count++;
    });
    return out;
}

// The words marked in the results, each once.
function marks_shown()
{
    const words = Array.from(document.querySelectorAll('.search-result-snippet mark')).map(v => v.textContent.toLowerCase());
    return Array.from(new Set(words));
}

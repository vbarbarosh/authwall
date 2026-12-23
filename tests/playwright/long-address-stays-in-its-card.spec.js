const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

const TOKEN = 'awp_7Hk2Qm9xExampleTokenShownOnce0123456789abcd';

// A mailbox's name has 64 letters at most.
const ADDRESS = `${'x'.repeat(64)}@authwall.test`;
const NAME = 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft';

// An address is one long word, and so is a token: every view that names one
// keeps it in its card, on a phone as on a desk. A card hides what leaves it,
// so the end of the address a letter went to was cut off (AW-161).
for (const width of [360, 1280]) {
    test.describe(`a long address, at ${width} px`, function () {

        test.use({viewport: {width, height: 900}});

        test('stays in the card of every view of its account, and so does a long name', async function ({page}) {
            await sign_up_with_primary(page, {address_length: ADDRESS.length});
            await page.goto('/auth/profile');
            await expect(page.locator('#preloader')).toHaveCount(0);
            await page.locator('#p-name').fill(NAME);
            await page.locator('#p-save').click();
            await expect(page.locator('#p-display-name')).toHaveText(NAME);

            const views = await page.evaluate(() => Array.from(document.querySelectorAll('[data-view]')).map(v => v.dataset.view));
            const outside = [];
            for (const view of views) {
                await page.evaluate(v => window.view_show(v, true, true), view);
                await expect(page.locator(`[data-view="${view}"]`)).toBeVisible();
                outside.push(...await page.evaluate(texts_find_outside));
            }
            expect(outside).toEqual([]);
        });

        test('stays in the card once a reset was asked for it', async function ({page}) {
            await page.goto('/auth/password-reset');
            await page.locator('#pr-email').fill(ADDRESS);
            await page.locator('#pr-submit').click();
            await expect(page.locator('#pr-sent-email')).toHaveText(ADDRESS);
            expect(await page.evaluate(texts_find_outside)).toEqual([]);
        });

        test('a new token stays in the card, clear of its copy button', async function ({page}) {
            await sign_up_with_primary(page);
            await page.route(v => v.pathname === '/auth/status', async function (route) {
                const response = await route.fetch();
                const status = await response.json();
                status.actions.can_manage_personal_access_tokens = true;
                status.personal_access_tokens = [];
                await route.fulfill({response, json: status});
            });
            await page.route(v => v.pathname === '/auth/personal-access-tokens', async function (route) {
                await ((route.request().method() === 'POST') ? route.fulfill({json: {token: TOKEN}}) : route.fallback());
            });
            await page.goto('/auth/personal-access-tokens');
            await page.locator('#pat-label').fill('backup');
            await page.locator('#pat-create').click();
            await expect(page.locator('#pat-token')).toHaveText(TOKEN);
            expect(await page.evaluate(texts_find_outside)).toEqual([]);
        });

    });
}

// Runs in the page: each line of text of the view shown that leaves its card
// or lies under a button beside it, and each text cut with an ellipsis whose
// tooltip does not hold the whole of it.
function texts_find_outside()
{
    const view = document.querySelector('[data-view].active');
    const card = view.querySelector('.card').getBoundingClientRect();
    const buttons = Array.from(view.querySelectorAll('button')).filter(v => v.getClientRects().length > 0);
    const texts = document.createTreeWalker(view, NodeFilter.SHOW_TEXT);
    const out = [];
    while (texts.nextNode()) {
        const text = texts.currentNode;
        const parent = text.parentElement;
        const name = `${view.dataset.view}: "${text.textContent.trim().slice(0, 30)}"`;
        if (getComputedStyle(parent).textOverflow === 'ellipsis') {
            if ((parent.scrollWidth > parent.clientWidth) && (parent.title !== text.textContent)) {
                out.push(`${name} is cut, with no tooltip`);
            }
            continue;
        }
        const range = document.createRange();
        range.selectNodeContents(text);
        for (const line of range.getClientRects()) {
            if ((line.left < card.left) || (line.right > card.right)) {
                out.push(`${name} leaves the card: ${Math.round(line.left)} to ${Math.round(line.right)} px`);
            }
            if (buttons.some(v => !v.contains(parent) && is_over(v.getBoundingClientRect(), line))) {
                out.push(`${name} lies under a button`);
            }
        }
    }
    return out;

    function is_over(a, b) {
        return (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5) && (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5);
    }
}

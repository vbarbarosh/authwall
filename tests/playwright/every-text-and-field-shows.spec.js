const contrast_failures_of = require('./contrast_failures_of');
const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

const DAY = 86400000;

// The edge of a field is all that shows where it is, a code box above all:
// it has no label of its own and no placeholder.
const FIELDS = [
    {selector: 'input:not([type="file"]), select', pseudo: null, property: 'borderTopColor', ratio: 3},
    {selector: 'input', pseudo: '::placeholder', property: 'color', ratio: 4.5},
];

// The initials stand on a gradient, which the check does not read: white on
// indigo to violet, 4.2 to 1 at its palest, where letters of their size need
// 3 to 1.
const SKIP = '.avatar';

// Every text of every view reads at 4.5 to 1 against what is behind it, 3 to
// 1 when large, and every field has an edge of 3 to 1 (WCAG 1.4.3, 1.4.11;
// AW-197, AW-198). The edge was 1.24 to 1; the version link, the chips
// "Unverified", "Linked" and "Expired", and a row under the pointer fell to
// between 4.23 and 4.41.
test.describe('every text and every field shows', function () {

    test('in every view, signed out', async function ({page}) {
        await page_open(page, '/auth/sign-in');
        expect(await views_find_pale(page)).toEqual([]);
    });

    test('in every view, signed in', async function ({page}) {
        await sign_up_with_primary(page, {primary: false});
        await page_open(page, '/auth/profile');
        expect(await views_find_pale(page)).toEqual([]);
    });

    // The rows are drawn again by each status read: once none is on its way,
    // the row under the pointer stays.
    for (const [path, count] of [['/auth/profile', 4], ['/auth/sessions', 1], ['/auth/personal-access-tokens', 3]]) {
        test(`in the rows of ${path}, each under the pointer too`, async function ({page}) {
            await sign_up_with_primary(page, {primary: false});
            await page.route(v => v.pathname === '/auth/status', status_with_rows_of_each_kind);
            await page_open(page, path);
            await page.waitForLoadState('networkidle');
            const rows = page.locator('[data-view].active').locator('.connection-item, .session-item');
            expect(await rows.count()).toBeGreaterThanOrEqual(count);
            expect(await page.evaluate(contrast_failures_of, {marks: FIELDS, skip: SKIP})).toEqual([]);
            for (const row of await rows.all()) {
                await row.hover();
                await expect(row).toHaveCSS('background-color', 'rgb(238, 241, 247)');
                expect(await page.evaluate(contrast_failures_of, {scope: '[data-view].active', skip: SKIP})).toEqual([]);
            }
        });
    }

    test('a field under the pointer', async function ({page}) {
        await page_open(page, '/auth/sign-in');
        await page.getByTestId('signin-username').hover();
        await page.evaluate(() => Promise.all(document.getAnimations().map(v => v.finished)));
        expect(await page.evaluate(contrast_failures_of, {marks: FIELDS})).toEqual([]);
    });

});

// Opens a page and waits for it to be drawn: the preloader faded and gone.
async function page_open(page, path)
{
    await page.goto(path);
    await expect(page.locator('#preloader')).toHaveCount(0);
}

// What is too pale in each view, with all a view keeps hidden till it is
// needed, an error or a notice, on show.
async function views_find_pale(page)
{
    const views = await page.evaluate(() => Array.from(document.querySelectorAll('[data-view]')).map(v => v.dataset.view));
    const out = [];
    for (const view of views) {
        await page.evaluate(v => window.view_show(v, true, true), view);
        await expect(page.locator(`[data-view="${view}"]`)).toBeVisible();
        await page.evaluate(view_show_all, view);
        out.push(...(await page.evaluate(contrast_failures_of, {marks: FIELDS, skip: SKIP})).map(v => `${view}: ${v}`));
    }
    return out;
}

function view_show_all(view)
{
    for (const element of document.querySelectorAll(`[data-view="${view}"] *`)) {
        if (element.style.display === 'none') {
            element.style.display = '';
        }
    }
}

// Two providers connected, one of them not confirmed, and a token of each
// kind: a new one, one about to expire, one expired.
async function status_with_rows_of_each_kind(route)
{
    const response = await route.fetch();
    const status = await response.json();
    const token = {last_used_ip: null, last_used_at: null, token_prefix: 'awp_7Hk2Qm9x'};
    status.providers.push({uid: 'p1', type: 'oauth_google', value: '1', provider_email: 'ada@authwall.test', verified_at: new Date().toISOString()});
    status.providers.push({uid: 'p2', type: 'oauth_github', value: '2', provider_email: 'ada@authwall.test', verified_at: null});
    status.actions.can_manage_personal_access_tokens = true;
    status.personal_access_tokens = [
        {...token, uid: 't1', label: 'My laptop', expires_at: new Date(Date.now() + 90*DAY).toISOString()},
        {...token, uid: 't2', label: 'Backup', expires_at: new Date(Date.now() + 3*DAY).toISOString()},
        {...token, uid: 't3', label: 'Old laptop', expires_at: new Date(Date.now() - 3*DAY).toISOString()},
    ];
    await route.fulfill({response, json: status});
}

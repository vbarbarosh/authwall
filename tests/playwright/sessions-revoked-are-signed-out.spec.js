const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const LAPTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0';

// Three browsers signed in to one account: a session revoked on the page of
// one is signed out in its own browser, and no other is.
test.describe('a session revoked is signed out in its own browser', function () {

    test('Revoke: the browser of that row, and no other', async function ({page, browser, baseURL}) {
        await using others = await account_open_in_three(page, browser, baseURL);
        const rows = page.locator('#sessions-others .session-item');
        await expect(rows).toHaveCount(2);

        await rows.filter({hasText: 'Safari on iPhone'}).getByRole('button', {name: 'Revoke'}).click();
        await expect(rows).toHaveCount(1);
        await expect(rows).toContainText('Firefox on Windows');
        await expect(others.phone).toHaveURL(/\/auth\/profile$/);
        await others.phone.reload();
        await expect(others.phone.getByTestId('signin-view')).toBeVisible();
        await others.laptop.reload();
        await expect(others.laptop.getByTestId('profile-view')).toBeVisible();
    });

    test('Revoke all other sessions: every browser but this one', async function ({page, browser, baseURL}) {
        await using others = await account_open_in_three(page, browser, baseURL);

        await page.getByRole('button', {name: 'Revoke all other sessions'}).click();
        await expect(page.locator('#sessions-others')).toHaveText('No other active sessions.');
        for (const other of [others.phone, others.laptop]) {
            await other.reload();
            await expect(other.getByTestId('signin-view')).toBeVisible();
        }
        await page.reload();
        await expect(page.getByTestId('sessions-current-badge')).toBeVisible();
    });

    test('refused, the page says why and the sessions stay listed', async function ({page, browser, baseURL}) {
        await using others = await account_open_in_three(page, browser, baseURL);
        await page.route(v => v.pathname === '/auth/sessions/revoke-all', v => v.fulfill({status: 503, json: {error: 'The database is away: try again'}}));

        await page.getByRole('button', {name: 'Revoke all other sessions'}).click();
        await expect(page.locator('#sess-error')).toHaveText('The database is away: try again');
        await expect(page.locator('#sessions-others .session-item')).toHaveCount(2);
        await expect(page.getByRole('button', {name: 'Revoke all other sessions'})).toBeEnabled();
        await others.phone.reload();
        await expect(others.phone.getByTestId('profile-view')).toBeVisible();
    });

});

// The sessions page of an account signed in here, with its profile open on a
// phone and on a laptop.
async function account_open_in_three(page, browser, baseURL)
{
    const {username} = await sign_up_with_primary(page);
    const contexts = [];
    const pages = [];
    for (const user_agent of [PHONE, LAPTOP]) {
        const context = await browser.newContext({baseURL, userAgent: user_agent});
        contexts.push(context);
        const {csrf_token} = await (await context.request.get('/auth/status')).json();
        await context.request.post('/auth/sign-in', {form: {username, password: 'pass1234', _csrf: csrf_token}});
        const other = await context.newPage();
        await other.goto('/auth/profile');
        await expect(other.getByTestId('profile-view')).toBeVisible();
        pages.push(other);
    }
    await page.goto('/auth/sessions');
    await expect(page.locator('#sessions-others .session-item')).toHaveCount(2);
    return {
        phone: pages[0],
        laptop: pages[1],
        [Symbol.asyncDispose]: () => Promise.all(contexts.map(v => v.close())),
    };
}

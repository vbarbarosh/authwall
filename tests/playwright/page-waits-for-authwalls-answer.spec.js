const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

const WAITING = 'Authwall does not answer yet. This page opens by itself once it does.';

const NO_ANSWERS = [
    {name: 'a proxy says 502', answer: {status: 502, contentType: 'text/html', body: '<h1>502 Bad Gateway</h1>'}},
    {name: 'a gateway says 503 in its JSON', answer: {status: 503, json: {message: 'Service Unavailable'}}},
    {name: 'a Wi-Fi portal answers with its page', answer: {status: 200, contentType: 'text/html', body: '<h1>Welcome</h1>'}},
    {name: 'there is no connection', answer: null},
];

test.describe('a page whose status does not come', function () {

    for (const {name, answer} of NO_ANSWERS) {
        test(`says so, and opens by itself once it does: ${name}`, async function ({page}) {
            const away = await status_away(page, answer);
            await page.goto('/auth/sign-in');

            await expect(page.getByTestId('preloader-word')).toHaveText(WAITING);
            await expect(page.getByTestId('signin-view')).toBeHidden();

            away.is_over = true;
            await expect(page.getByTestId('signin-view')).toBeVisible();
            await expect(page.locator('#preloader')).toHaveCount(0);
        });
    }

    test('says so when the answer takes long', async function ({page}) {
        const answered = Promise.withResolvers();
        await page.route('**/auth/status', async function (route) {
            await answered.promise;
            await route.continue();
        });
        await page.clock.install();
        await page.goto('/auth/sign-in');

        await expect(page.getByTestId('preloader-word')).toBeEmpty();
        await page.clock.fastForward(5000);
        await expect(page.getByTestId('preloader-word')).toHaveText(WAITING);

        answered.resolve();
        await expect(page.getByTestId('signin-view')).toBeVisible();
    });

    test('keeps the account view that is open: a gateway’s JSON signs nobody out', async function ({page}) {
        await sign_up_with_primary(page);
        await page.goto('/auth/profile');
        await expect(page.getByTestId('profile-view')).toBeVisible();

        await status_away(page, {status: 503, json: {message: 'Service Unavailable'}});
        const refused = page.waitForResponse('**/auth/status');
        await page.getByTestId('profile-view').getByRole('link', {name: 'Sessions'}).click();
        await (await refused).finished();

        await expect(page.locator('[data-view="sessions"]')).toBeVisible();
        await expect(page).toHaveURL(/\/auth\/sessions$/);
    });

});

// Short of time, a browser first draws the page with the preloader's fade
// done, and tells of no end: WebKit kept the preloader, unseen, in more than
// half of such pages. Here the page hears of no end at all.
test('the preloader goes though the browser tells of no end of its fade', async function ({page}) {
    await page.addInitScript(function () {
        window.addEventListener('transitionend', v => v.stopImmediatePropagation(), true);
    });
    await page.goto('/auth/sign-in');
    await expect(page.getByTestId('signin-view')).toBeVisible();
    await expect(page.locator('#preloader')).toHaveCount(0);
});

// /auth/status goes unanswered, `answer` in its place or no connection for
// null, till `is_over`.
async function status_away(page, answer)
{
    const out = {is_over: false};
    await page.route('**/auth/status', async function (route) {
        if (out.is_over) {
            await route.continue();
            return;
        }
        await (answer ? route.fulfill(answer) : route.abort());
    });
    return out;
}

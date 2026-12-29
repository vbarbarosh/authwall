const sign_in_as_seeded_user = require('./sign_in_as_seeded_user');
const {expect, test} = require('@playwright/test');

const DOCS = 'http://127.0.0.1:3100';
const TOKEN = 'awp_7Hk2Qm9xExampleTokenShownOnce0123456789';

// A person who asked their system for less motion was carried down the page
// all the same: a browser slides on 'smooth' whatever they asked, for a third
// of a second or more, and a press that met the slide did nothing. Every spec
// runs with less motion asked for (playwright.config.js).
test.describe('a person who asked for less motion', function () {

    test('is taken to a new access token at once', async function ({page}) {
        await sign_in_as_seeded_user(page);
        await page.route(v => v.pathname === '/auth/status', status_with_tokens_on);
        await page.route(v => v.pathname === '/auth/personal-access-tokens', token_made);
        await page.goto('/auth/personal-access-tokens');
        await page.locator('#pat-label').fill('ci');
        await places_watch(page);
        await page.locator('#pat-create').evaluate(v => v.click());
        await expect(page.locator('#pat-token')).toBeInViewport();
        await expect(page.locator('#pat-token')).toHaveText(TOKEN);
        expect(await places_seen(page)).toHaveLength(2);
        await page.unrouteAll({behavior: 'wait'});
    });

    test('is taken to the first match of the documentation\'s search at once', async function ({page}) {
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
        await page.goto(`${DOCS}/single/index.html`);
        await page.locator('.search-input').fill('cookie');
        await page.evaluate(() => window.scrollTo(0, 3000));
        await places_watch(page);
        await page.locator('.search-input').press('Enter');
        await expect.poll(async () => (await places_seen(page)).length).toBeGreaterThan(1);
        expect(await places_seen(page)).toHaveLength(2);
    });

});

// Where the page stands, frame by frame, each place once.
async function places_watch(page)
{
    await page.evaluate(function () {
        window.places = [];
        place_note();

        function place_note() {
            const y = Math.round(window.scrollY);
            if (y !== window.places[window.places.length - 1]) {
                window.places.push(y);
            }
            window.requestAnimationFrame(place_note);
        }
    });
}

// A slide lasts under a second.
async function places_seen(page)
{
    await page.waitForTimeout(1000);
    return page.evaluate(() => window.places);
}

async function status_with_tokens_on(route)
{
    const response = await route.fetch();
    const status = await response.json();
    status.actions.can_manage_personal_access_tokens = true;
    status.personal_access_tokens = [];
    await route.fulfill({response, json: status});
}

async function token_made(route)
{
    if (route.request().method() !== 'POST') {
        await route.fallback();
        return;
    }
    await route.fulfill({json: {token: TOKEN}});
}

const sign_up_with_primary = require('./sign_up_with_primary');
const {expect, test} = require('@playwright/test');

const PROVIDERS = [
    {name: 'Google', page: 'https://accounts.google.com/o/oauth2/v2/auth'},
    {name: 'GitHub', page: 'https://github.com/login/oauth/authorize'},
    {name: 'Discord', page: 'https://discord.com/oauth2/authorize'},
];

// What tests/api/stories/connect_starts_from_the_profile_alone.md tells of
// the browser. The providers' pages and the other site are the test's.
test.describe('a connect starts from the profile alone', function () {

    for (const provider of PROVIDERS) {
        test(`Connect beside ${provider.name} opens its page, and Back brings the profile back`, async function ({page}) {
            await sign_up_with_primary(page);
            await page.route(v => v.href.startsWith(provider.page), v => v.fulfill({contentType: 'text/html', body: `<h1>${provider.name}</h1>`}));
            await page.goto('/auth/profile');
            await connect_button(page, provider.name).click();

            await expect(page.getByRole('heading', {name: provider.name})).toBeVisible();
            const {searchParams} = new URL(page.url());
            expect(searchParams.get('state')).toMatch(/^connect_/);
            expect(searchParams.get('client_id')).toBe(`playwright_${provider.name.toLowerCase()}_client_id`);

            await page.goBack();
            await expect(connect_button(page, provider.name)).toBeVisible();
            await expect(connect_button(page, provider.name)).not.toHaveAttribute('aria-disabled');
        });
    }

    test('a link on another site opens the profile, told that nothing was connected; Connect there then goes on', async function ({page, baseURL}) {
        await sign_up_with_primary(page);
        const asked = [];
        await page.route(v => v.href.startsWith(PROVIDERS[0].page), function (route) {
            asked.push(route.request().url());
            return route.fulfill({contentType: 'text/html', body: '<h1>Google</h1>'});
        });
        await page.route('http://elsewhere.test/', v => v.fulfill({contentType: 'text/html', body: `<a href="${baseURL}/auth/google?connect=1">Photos of the party</a>`}));
        await page.goto('http://elsewhere.test/');
        await page.getByRole('link', {name: 'Photos of the party'}).click();

        await expect(page.getByTestId('profile-error')).toHaveText('Nothing was connected: press Connect beside the account you want');
        await expect(page).toHaveURL('/auth/profile');
        expect(asked).toEqual([]);

        await connect_button(page, 'Google').click();
        await expect(page.getByRole('heading', {name: 'Google'})).toBeVisible();
    });

    test('a connect refused says why, and leaves the profile as it was', async function ({page}) {
        await sign_up_with_primary(page);
        await page.goto('/auth/profile');
        await page.route('/auth/google/connect', v => v.abort());
        const dialog = page.waitForEvent('dialog');
        const click = connect_button(page, 'Google').click();
        const alert = await dialog;
        expect(alert.message()).toBe('Authwall could not be reached: check the connection and try again');
        await alert.accept();
        await click;

        await expect(page).toHaveURL('/auth/profile');
        await expect(connect_button(page, 'Google')).not.toHaveAttribute('aria-disabled');
    });

});

// The button of a provider's row under "Connected identities".
function connect_button(page, name)
{
    return page.getByTestId('profile-connections').locator('.connection-item', {hasText: name}).getByRole('button', {name: 'Connect', exact: true});
}

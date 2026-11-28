const {test, expect} = require('@playwright/test');

// With JavaScript off (Tor Browser's Safest level, a locked-down browser),
// every page showed the logo alone: no form, and no word of why. Every page
// is spa.html, which never leaves its preloader without a script; the
// preloader now says why. See
// tests/api/stories/sign_in_page_without_javascript_says_why.md.
test.describe('sign-in without javascript', function () {

    test.use({javaScriptEnabled: false});

    test.beforeEach(async function ({page}) {
        // Render the deployed layout: localhost enables the development toolbar.
        await page.route('http://authwall.test/**', async function (route) {
            const url = new URL(route.request().url());
            url.host = 'localhost:3000';
            const response = await route.fetch({url: url.toString()});
            await route.fulfill({response});
        });
    });

    for (const path of ['/auth/sign-in', '/auth/sign-up', '/auth/magic-link']) {
        test(`says that JavaScript is needed to sign in: ${path}`, async function ({page}) {
            await page.goto(`http://authwall.test${path}`);
            await expect(page.getByTestId('noscript-notice')).toHaveText('Turn on JavaScript to sign in.');
            await expect(page.getByText(/JavaScript/i)).toBeVisible();
        });
    }

    // A phone's narrow screen: the line wraps under the name, inside the
    // screen, never over the logo.
    test('the line stands under the logo, inside a 320 px screen', async function ({page}) {
        await page.setViewportSize({width: 320, height: 568});
        await page.goto('http://authwall.test/auth/sign-in');
        const name = await page.locator('.preloader-name').boundingBox();
        const notice = await page.getByTestId('noscript-notice').boundingBox();
        expect(notice.y).toBeGreaterThanOrEqual(name.y + name.height);
        expect(notice.x).toBeGreaterThanOrEqual(0);
        expect(notice.x + notice.width).toBeLessThanOrEqual(320);
        expect(notice.y + notice.height).toBeLessThanOrEqual(568);
    });

});

// With JavaScript on, the line is never drawn.
test.describe('sign-in with javascript', function () {

    test('shows no JavaScript line', async function ({page}) {
        await page.goto('/auth/sign-in');
        await expect(page.getByTestId('signin-form')).toBeVisible();
        await expect(page.getByText('Turn on JavaScript to sign in.')).toBeHidden();
    });

});

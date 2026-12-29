const sign_up_with_primary = require('./sign_up_with_primary');
const {expect, test} = require('@playwright/test');

// The demo bar, a row of links to every view for whoever makes a theme
// (docs/themes.md, See every screen). They look at their page as a phone has
// it too, in a narrow window.
test.describe('the demo bar', function () {

    for (const width of [320, 768, 1280]) {
        test(`${width}px: each link is whole in the bar, and none lies on another`, async function ({page}) {
            await page.setViewportSize({width, height: 800});
            await page.goto('/auth/sign-in');
            await expect(page.locator('#preloader')).toHaveCount(0);

            const bar = await page.locator('.demo-bar').boundingBox();
            const boxes = [];
            for (const link of await page.locator('.demo-bar strong, .demo-btn:visible, .demo-tag').all()) {
                boxes.push({name: await link.innerText(), ...await link.boundingBox()});
            }
            expect(boxes.length).toBeGreaterThan(15);
            const outside = boxes.filter(v => (v.x < 0) || (v.x + v.width > width) || (v.y < bar.y) || (v.y + v.height > bar.y + bar.height));
            expect(outside.map(v => v.name)).toEqual([]);
            const on_another = boxes.filter((v, i) => boxes.slice(i + 1).some(vv => is_over(v, vv)));
            expect(on_another.map(v => v.name)).toEqual([]);

            const card = await page.locator('[data-view].active .card').boundingBox();
            expect(card.y).toBeGreaterThanOrEqual(bar.y + bar.height);
        });
    }

    test('it has a link to every view of the page, and each is drawn with its words', async function ({page}) {
        await sign_up_with_primary(page);
        await page.goto('/auth/profile');
        await expect(page.locator('#preloader')).toHaveCount(0);

        const views = await page.evaluate(() => Array.from(document.querySelectorAll('[data-view]')).map(v => v.dataset.view));
        expect(views.length).toBeGreaterThan(20);
        for (const view of views) {
            await page.locator(`.demo-btn[data-goto="${view}"]`).click();
            const active = page.locator('[data-view].active');
            await expect(active).toHaveAttribute('data-view', view);
            await expect(active.locator('h1:visible')).toHaveText(/\w/);
        }
    });

    // A theme's maker changes the page and loads it again.
    test('the view of a mailed link is drawn as one that works, after a reload and Back too', async function ({page}) {
        const asked = [];
        page.on('request', v => v.url().includes('/auth/email-verify/confirm/') && asked.push(v.url()));
        await page.goto('/auth/sign-in');
        await expect(page.locator('#preloader')).toHaveCount(0);

        await page.locator('.demo-btn[data-goto="link"]').click();
        await link_expect_drawn(page);
        await page.reload();
        await link_expect_drawn(page);
        await page.locator('.demo-btn[data-goto="sign-in"]').click();
        await page.goBack();
        await link_expect_drawn(page);
        expect(asked).toEqual([]);
    });

});

async function link_expect_drawn(page)
{
    await expect(page.getByTestId('link-title')).toHaveText('Confirm your email');
    await expect(page.getByTestId('link-text')).toHaveText('Confirm you@example.com as the address of your account.');
    await expect(page.getByTestId('link-submit')).toHaveText('Confirm email');
    await expect(page.getByTestId('link-submit')).toBeEnabled();
    await expect(page.getByTestId('link-error')).toBeHidden();
}

function is_over(a, b)
{
    return (a.x < b.x + b.width) && (b.x < a.x + a.width) && (a.y < b.y + b.height) && (b.y < a.y + a.height);
}

const {test, expect} = require('@playwright/test');

// A photo over the 5 MB limit is refused in words under Save changes, and
// nothing of that save is kept. The server's part, the refusal kept out of
// Sentry and the log's stack-free side, is
// tests/api/stories/photo_over_the_limit_is_refused_naming_the_limit.test.js.
test.describe('a profile photo over the limit', function () {

    async function account_sign_up(page) {
        const username = `ph${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const status = await (await page.request.get('/auth/status')).json();
        await page.request.post('/auth/sign-up', {form: {username, password: 'pass1234', password_confirm: 'pass1234', _csrf: status.csrf_token}});
    }

    for (const width of [320, 760]) {
        test(`${width}px: is refused in words under Save changes, the limit on one line`, async function ({page}) {
            await page.setViewportSize({width, height: 900});
            await account_sign_up(page);
            await page.goto('/auth/profile');
            await expect(page.locator('#preloader')).toHaveCount(0);

            await page.locator('#p-name').fill('Ann Lee');
            await page.locator('#p-avatar-file').setInputFiles({name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(6*1024*1024, 1)});
            await page.locator('#p-save').click();

            const error = page.locator('#p-save-error');
            await expect(error).toHaveText('This photo is too large: up to 5\u00a0MB');
            const box = await error.boundingBox();
            const save = await page.locator('#p-save').boundingBox();
            expect(save.y).toBeGreaterThanOrEqual(box.y + box.height);
            expect(await page.locator('#p-save-error-msg').evaluate(function (el) {
                const node = el.firstChild;
                const range = document.createRange();
                range.setStart(node, node.length - 4);
                range.setEnd(node, node.length);
                return new Set(Array.from(range.getClientRects()).map(v => Math.round(v.top))).size;
            })).toBe(1);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

            const status = await (await page.request.get('/auth/status')).json();
            expect(status.display_name).toBe(null);
            expect(status.avatar_url).toBe(null);
        });
    }

});

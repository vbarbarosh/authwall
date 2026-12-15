const {test, expect} = require('@playwright/test');

const PHOTO = {name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')};

// A photo saved by mistake (the wrong picture, a private one) could be
// replaced but never taken away. Remove photo shows while there is a photo,
// takes it away at once, and the initials come back; its old address no
// longer serves it. The server's part is
// tests/api/stories/profile_photo_removed_initials_come_back.test.js.
test.describe('profile photo removed, initials come back', function () {

    async function sign_up_with_photo(page, display_name) {
        const username = `pr${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const status = await (await page.request.get('/auth/status')).json();
        await page.request.post('/auth/sign-up', {form: {username, password: 'pass1234', password_confirm: 'pass1234', _csrf: status.csrf_token}});
        await page.goto('/auth/profile');
        await expect(page.getByRole('button', {name: 'Remove photo'})).toBeHidden();
        await page.locator('#p-name').fill(display_name);
        await page.locator('#p-avatar-file').setInputFiles(PHOTO);
        await page.locator('#p-save').click();
        // Offered as soon as the photo is saved, with no reload.
        await expect(page.getByRole('button', {name: 'Remove photo'})).toBeVisible();
    }

    test('is taken away at once and stays away', async function ({page}) {
        await sign_up_with_photo(page, 'Ann Lee');
        const src = await page.locator('#p-avatar img').getAttribute('src');
        await page.getByRole('button', {name: 'Remove photo'}).click();
        await expect(page.locator('#p-avatar')).toHaveText('AL');
        await expect(page.getByRole('button', {name: 'Remove photo'})).toBeHidden();
        await expect(page.getByText('Upload photo')).toBeVisible();
        expect((await page.request.get(src)).status()).toBe(404);
        await page.reload();
        await expect(page.locator('#p-avatar')).toHaveText('AL');
    });

    test('320px, a long name: both buttons in the card, apart', async function ({page}) {
        await page.setViewportSize({width: 320, height: 900});
        await sign_up_with_photo(page, 'Annabelle-Marguerite Leopoldina von Habsburg-Lothringen');
        const upload = await page.getByRole('button', {name: 'Upload photo'}).boundingBox();
        const remove = await page.getByRole('button', {name: 'Remove photo'}).boundingBox();
        const card = await page.locator('.avatar-upload').boundingBox();
        expect(remove.y).toBeGreaterThanOrEqual(upload.y + upload.height);
        expect(remove.x + remove.width).toBeLessThanOrEqual(card.x + card.width);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });

});

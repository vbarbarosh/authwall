const {test, expect} = require('@playwright/test');

const PHOTO = {name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')};

// A photo's address may stop answering: Facebook's expire, and an uploaded
// photo's file may be lost. The profile showed a broken image in the circle;
// it shows the initials, as with no photo. See
// tests/api/stories/profile_photo_that_does_not_load_shows_the_initials.md.
test.describe('profile photo that does not load', function () {

    test.beforeEach(async function ({page}) {
        const username = `pl${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const status = await (await page.request.get('/auth/status')).json();
        await page.request.post('/auth/sign-up', {form: {username, password: 'pass1234', password_confirm: 'pass1234', _csrf: status.csrf_token}});
        await page.goto('/auth/profile');
        await page.locator('#p-name').fill('Fay Smith');
        await page.locator('#p-avatar-file').setInputFiles(PHOTO);
        await page.locator('#p-save').click();
        await expect(page.getByRole('button', {name: 'Remove photo'})).toBeVisible();
    });

    test('shows the initials, and Remove photo takes its address away', async function ({page}) {
        await page.route('**/auth/uploads/**', v => v.fulfill({status: 403, contentType: 'text/plain', body: 'URL signature expired'}));
        await page.goto('/auth/profile');
        await expect(page.locator('#p-avatar')).toHaveText('FS');
        await expect(page.locator('#p-avatar img')).toHaveCount(0);

        // By its test id: while the removal is on its way the button says "Please wait…".
        await page.getByTestId('profile-avatar-remove').click();
        await expect(page.getByTestId('profile-avatar-remove')).toBeHidden();
        await expect(page.locator('#p-avatar')).toHaveText('FS');
        expect((await (await page.request.get('/auth/status')).json()).avatar_url).toBeNull();
    });

    test('a photo chosen while the old one still loads stays in sight', async function ({page}) {
        let answer;
        const answered = new Promise(v => answer = v);
        await page.route('**/auth/uploads/**', async function (route) {
            await answered;
            await route.fulfill({status: 403, contentType: 'text/plain', body: 'URL signature expired'});
        });
        await page.goto('/auth/profile', {waitUntil: 'commit'});
        const old = await page.locator('#p-avatar img').evaluateHandle(v => ({failed: new Promise(vv => v.addEventListener('error', vv))}));
        await page.locator('#p-avatar-file').setInputFiles(PHOTO);
        await expect(page.locator('#p-avatar img')).toHaveAttribute('src', /^data:image\/png/);
        answer();
        await old.evaluate(v => v.failed.then(() => null));
        await expect(page.locator('#p-avatar img')).toHaveAttribute('src', /^data:image\/png/);
    });

    test('a file picked that is no picture shows the initials until it is saved, and Save says so', async function ({page}) {
        await page.goto('/auth/profile');
        await expect(page.locator('#p-avatar img')).toBeVisible();
        await page.locator('#p-avatar-file').setInputFiles({name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a picture')});
        await expect(page.locator('#p-avatar')).toHaveText('FS');
        await expect(page.locator('#p-avatar img')).toHaveCount(0);

        await page.locator('#p-save').click();
        await expect(page.locator('#p-save-error-msg')).toHaveText('Invalid image');
        await expect(page.locator('#p-avatar img')).toHaveAttribute('src', /\/auth\/uploads\/.+\/avatar\.webp$/);
    });

    test('that loads is shown', async function ({page}) {
        await page.goto('/auth/profile');
        await expect.poll(() => page.locator('#p-avatar img').evaluate(v => v.naturalWidth)).toBeGreaterThan(0);
    });

});

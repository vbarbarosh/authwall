const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const PHOTO = {name: 'photo.png', mimeType: 'image/png', buffer: PNG};

// Ann types a new name on her profile, or chooses a photo, and before she
// saves it uses another form of the page. Each form's success draws the page
// anew: it put the stored name back over the one typed, and the stored photo
// over the one chosen, which the next save then sent, unseen. See
// tests/api/stories/typed_name_waits_for_its_own_save.md.
test.describe('a name typed on the profile waits for its own save', function () {

    test.beforeEach(async function ({page}) {
        await sign_up_with_primary(page);
        await page.goto('/auth/profile');
        await page.locator('#p-name').fill('Ann');
        await page.locator('#p-save').click();
        await expect(page.locator('#p-display-name')).toHaveText('Ann');
    });

    // Another form of the page, sent and done.
    async function change_password(page) {
        await page.locator('#p-curpass').fill('pass1234');
        await page.locator('#p-newpass').fill('pass12345');
        await page.locator('#p-newpass2').fill('pass12345');
        await page.locator('#p-chpw').click();
        await expect(page.locator('#p-chpw-ok')).toBeVisible();
    }

    // What the avatar shows: the address of its picture, or its letters.
    function avatar_shown(page) {
        return page.locator('#p-avatar').evaluate(v => v.querySelector('img') ? v.querySelector('img').src : v.textContent);
    }

    test('the password changed: the name typed stays, and is saved by its own button', async function ({page}) {
        await page.locator('#p-name').fill('Ann Lee');
        await change_password(page);
        await expect(page.locator('#p-name')).toHaveValue('Ann Lee');
        await expect(page.locator('#p-display-name')).toHaveText('Ann');

        await page.locator('#p-save').click();
        await expect(page.locator('#p-display-name')).toHaveText('Ann Lee');
        await page.reload();
        await expect(page.locator('#p-name')).toHaveValue('Ann Lee');
    });

    test('the photo removed: the name typed stays', async function ({page}) {
        await page.locator('#p-avatar-file').setInputFiles(PHOTO);
        await page.locator('#p-save').click();
        await expect(page.locator('#p-avatar-remove')).toBeVisible();
        await page.locator('#p-name').fill('Ann Lee');
        await page.locator('#p-avatar-remove').click();
        await expect(page.locator('#p-avatar-remove')).toBeHidden();
        await expect(page.locator('#p-name')).toHaveValue('Ann Lee');
    });

    test('another page of the account and back: the name typed stays', async function ({page}) {
        await page.locator('#p-name').fill('Ann Lee');
        await page.evaluate(() => view_show('sessions'));
        await expect(page.getByTestId('sessions-view')).toBeVisible();
        const status_read = page.waitForResponse('**/auth/status');
        await page.goBack();
        await status_read;
        await expect(page.getByTestId('profile-view')).toBeVisible();
        await expect(page.locator('#p-name')).toHaveValue('Ann Lee');
    });

    test('a photo chosen stays shown when the password is changed, and is the one saved', async function ({page}) {
        await page.locator('#p-avatar-file').setInputFiles(PHOTO);
        await expect.poll(() => avatar_shown(page)).toMatch(/^data:image/);
        await change_password(page);
        expect(await avatar_shown(page)).toMatch(/^data:image/);

        await page.locator('#p-save').click();
        await expect.poll(() => avatar_shown(page)).toMatch(/^http/);
    });

    test('a photo saved is sent once: the next save sends the name alone', async function ({page}) {
        await page.locator('#p-avatar-file').setInputFiles(PHOTO);
        await page.locator('#p-save').click();
        await expect.poll(() => avatar_shown(page)).toMatch(/^http/);
        const stored = await avatar_shown(page);

        await page.locator('#p-name').fill('Ann Lee');
        const saved = page.waitForRequest(v => (v.method() === 'POST') && v.url().endsWith('/auth/profile'));
        await page.locator('#p-save').click();
        expect((await saved).headers()['content-type']).toContain('application/x-www-form-urlencoded');
        await expect(page.locator('#p-display-name')).toHaveText('Ann Lee');
        expect(await avatar_shown(page)).toBe(stored);
    });

    // Firefox puts back what the fields of a page held when it is loaded
    // again: a photo chosen came back with no sign of it, and was sent.
    test('the page loaded again shows what is stored, and nothing waits', async function ({page}) {
        await page.locator('#p-name').fill('Ann Lee');
        await page.locator('#p-avatar-file').setInputFiles(PHOTO);
        await expect.poll(() => avatar_shown(page)).toMatch(/^data:image/);
        await page.reload();
        await expect(page.locator('#p-display-name')).toHaveText('Ann');
        await expect(page.locator('#p-name')).toHaveValue('Ann');
        expect(await avatar_shown(page)).toBe('A');
        expect(await page.locator('#p-avatar-file').evaluate(v => v.files.length)).toBe(0);
    });

    test('a name is shown as it was saved, its spaces gone', async function ({page}) {
        await page.locator('#p-name').fill('  Ann Lee  ');
        await page.locator('#p-save').click();
        await expect(page.locator('#p-display-name')).toHaveText('Ann Lee');
        await expect(page.locator('#p-name')).toHaveValue('Ann Lee');
    });

    test('a name typed on while it is being saved stays', async function ({page}) {
        let answer;
        const held = new Promise(v => answer = v);
        await page.route('**/auth/profile', async function (route) {
            await held;
            await route.continue();
        });
        await page.locator('#p-name').fill('Ann Lee');
        await page.locator('#p-save').click();
        await page.locator('#p-name').fill('Ann Lee-Jones');
        answer();
        await expect(page.locator('#p-display-name')).toHaveText('Ann Lee');
        await expect(page.locator('#p-name')).toHaveValue('Ann Lee-Jones');
    });

    test('another photo chosen while the first is being saved waits for the next save', async function ({page}) {
        let answer;
        const held = new Promise(v => answer = v);
        await page.route('**/auth/profile', async function (route) {
            await held;
            await route.continue();
        });
        await page.locator('#p-avatar-file').setInputFiles(PHOTO);
        await page.locator('#p-save').click();
        await page.locator('#p-avatar-file').setInputFiles({...PHOTO, name: 'second.png'});
        answer();
        await expect(page.locator('#p-save-ok')).toBeVisible();
        expect(await page.locator('#p-avatar-file').evaluate(v => v.files[0] && v.files[0].name)).toBe('second.png');
        expect(await avatar_shown(page)).toMatch(/^data:image/);
    });

});

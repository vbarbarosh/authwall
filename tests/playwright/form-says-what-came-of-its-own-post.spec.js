const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

const NAME_TOO_LONG = 'Display name must be at most 100 characters';
const PASSWORD_WRONG = 'Current password is incorrect';
const FORM_TOO_LARGE = 'The form is too large to send: shorten what you typed';

// Answers that are not Authwall's own: a page of a portal or a proxy, a
// redirect to a page, a gateway's JSON. None is a save.
const ANSWERS_NOT_AUTHWALLS = [
    {
        name: 'a page answered with 200',
        fulfill: {status: 200, contentType: 'text/html', body: '<!DOCTYPE html><html><body><h1>Sign in to the Wi-Fi</h1></body></html>'},
        message: 'The request did not go through, try again',
    },
    {
        name: 'a redirect to a page',
        redirect: true,
        message: 'The request did not go through, try again',
    },
    {
        name: 'a gateway\'s JSON 502',
        fulfill: {status: 502, contentType: 'application/json', body: '{"message":"Bad Gateway"}'},
        message: 'The request did not go through (HTTP 502), try again',
    },
];

// A photo the profile refuses, and the refusal it reads.
const PHOTOS_REFUSED = [
    {refusal: 'Invalid file type', file: {name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a photo')}},
    {refusal: 'Invalid image', file: {name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('not a photo')}},
];

// A 1x1 PNG.
const PHOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

// The two forms that show a success banner: what a save of each types and
// draws once it is answered, the banner it shows, and the refusal of a save
// that follows.
const FORMS_WITH_BANNERS = [
    {
        name: 'the profile',
        ok: '#p-save-ok',
        ok_text: 'Profile saved.',
        error: '#p-save-error-msg',
        refusal: NAME_TOO_LONG,
        save: async function (page, n) {
            await page.locator('#p-name').fill(`Ann Lee ${n}`);
            await page.locator('#p-save').click();
            await expect(page.locator('#p-display-name')).toHaveText(`Ann Lee ${n}`);
        },
        save_refused: async function (page) {
            await page.locator('#p-name').fill('x'.repeat(101));
            await page.locator('#p-save').click();
        },
    },
    {
        name: 'the password form',
        ok: '#p-chpw-ok',
        ok_text: 'Password updated.',
        error: '#p-chpw-error-msg',
        refusal: PASSWORD_WRONG,
        save: async function (page, n) {
            await page.getByTestId('profile-current-password').fill((n === 1) ? 'pass1234' : `new-pass-${n - 1}`);
            await page.getByTestId('profile-new-password').fill(`new-pass-${n}`);
            await page.getByTestId('profile-new-password-confirm').fill(`new-pass-${n}`);
            await page.getByTestId('profile-password-submit').click();
            await expect(page.getByTestId('profile-new-password')).toHaveValue('');
        },
        save_refused: async function (page) {
            await page.getByTestId('profile-current-password').fill('not-the-password');
            await page.getByTestId('profile-new-password').fill('another-pass-1');
            await page.getByTestId('profile-new-password-confirm').fill('another-pass-1');
            await page.getByTestId('profile-password-submit').click();
        },
    },
];

// See tests/api/stories/form_says_what_came_of_its_own_post.md.
test.describe('a form says what came of its own post', function () {

    async function profile_open(page) {
        await page.goto('/auth/profile');
        await expect(page.locator('#preloader')).toHaveCount(0);
    }

    // The posts of `path` get `answer`; everything else goes through. A
    // redirect is a real one, /auth's to sign-in: WebKit's routes fulfill no
    // redirect.
    async function answer_posts(page, path, answer) {
        await page.route(`**${path}`, function (route) {
            if (route.request().method() !== 'POST') {
                return route.continue();
            }
            if (answer.redirect) {
                return route.continue({url: new URL('/auth', route.request().url()).href, method: 'GET'});
            }
            return route.fulfill(answer.fulfill);
        });
    }

    test('two tabs: the name refused is told in the tab that saved it, the other says nothing', async function ({context}) {
        const tab = await context.newPage();
        const other = await context.newPage();
        await sign_up_with_primary(tab);
        await profile_open(tab);
        await profile_open(other);

        // The other tab reloads while the save is on its way back.
        await tab.route('**/auth/profile', async function (route) {
            if (route.request().method() !== 'POST') {
                return route.continue();
            }
            const response = await route.fetch();
            await profile_open(other);
            return route.fulfill({response});
        });
        await tab.locator('#p-name').fill('x'.repeat(101));
        await tab.locator('#p-save').click();

        await expect(tab.locator('#p-save-error-msg')).toHaveText(NAME_TOO_LONG);
        await expect(tab.locator('#p-save-ok')).toBeHidden();
        await expect(other.getByTestId('profile-error')).toBeHidden();
        const status = await (await tab.request.get('/auth/status')).json();
        expect(status.display_name).toBe(null);
    });

    test('two tabs: the password refused is told in the tab that sent it, the other says nothing', async function ({context}) {
        const tab = await context.newPage();
        const other = await context.newPage();
        await sign_up_with_primary(tab);
        await profile_open(tab);
        await profile_open(other);

        await tab.route('**/auth/change-password', async function (route) {
            const response = await route.fetch();
            await profile_open(other);
            return route.fulfill({response});
        });
        await FORMS_WITH_BANNERS[1].save_refused(tab);

        await expect(tab.locator('#p-chpw-error-msg')).toHaveText(PASSWORD_WRONG);
        await expect(tab.locator('#p-chpw-ok')).toBeHidden();
        await expect(other.getByTestId('profile-error')).toBeHidden();
    });

    for (const answer of ANSWERS_NOT_AUTHWALLS) {

        test(`the name saved, ${answer.name}: not a save, and said so`, async function ({page}) {
            await sign_up_with_primary(page);
            await profile_open(page);
            await answer_posts(page, '/auth/profile', answer);

            await page.locator('#p-name').fill('Ann Lee');
            await page.locator('#p-save').click();
            await expect(page.locator('#p-save-error-msg')).toHaveText(answer.message);
            await expect(page.locator('#p-save-ok')).toBeHidden();
            await expect(page.locator('#p-save')).toHaveText('Save changes');
        });

        test(`a photo saved, ${answer.name}: not a save, and said so`, async function ({page}) {
            await sign_up_with_primary(page);
            await profile_open(page);
            await answer_posts(page, '/auth/profile', answer);

            await page.locator('#p-avatar-file').setInputFiles({name: 'photo.png', mimeType: 'image/png', buffer: PHOTO});
            await page.locator('#p-save').click();
            await expect(page.locator('#p-save-error-msg')).toHaveText(answer.message);
            await expect(page.locator('#p-save-ok')).toBeHidden();
        });

        test(`a token created, ${answer.name}: no token, and said so`, async function ({page}) {
            await sign_up_with_primary(page);
            await profile_open(page);
            await answer_posts(page, '/auth/personal-access-tokens', answer);

            // Tokens are off on the e2e server: the page's JSON post is made
            // as the tokens view makes it.
            const created = await page.evaluate(() => http_post_json('/auth/personal-access-tokens', {label: 'ci', expires_days: '30'}));
            expect(created).toEqual({data: null, error: answer.message, is_confirmation_asked: false});
        });
    }

    // A form's post that went through is answered with where the page goes;
    // a JSON answer without it is no landing to go to, and no save.
    test('the name saved, a JSON answer with no landing: not a save, and the page stays', async function ({page}) {
        await sign_up_with_primary(page);
        await profile_open(page);
        await answer_posts(page, '/auth/profile', {fulfill: {status: 200, json: {}}});

        await page.locator('#p-name').fill('Ann Lee');
        await page.locator('#p-save').click();
        await expect(page.locator('#p-save-error-msg')).toHaveText('The request did not go through, try again');
        await expect(page.locator('#p-save-ok')).toBeHidden();
        expect(new URL(page.url()).pathname).toBe('/auth/profile');
    });

    test('a name of 150,000 letters pasted: refused in words, nothing saved', async function ({page}) {
        await sign_up_with_primary(page);
        await profile_open(page);

        await page.locator('#p-name').fill('x'.repeat(150000));
        await page.locator('#p-save').click();
        await expect(page.locator('#p-save-error-msg')).toHaveText(FORM_TOO_LARGE);
        await expect(page.locator('#p-save-ok')).toBeHidden();
        const status = await (await page.request.get('/auth/status')).json();
        expect(status.display_name).toBe(null);
    });

    for (const photo of PHOTOS_REFUSED) {

        test(`a photo refused (${photo.refusal}) is no longer chosen: the name saved next goes alone`, async function ({page}) {
            await sign_up_with_primary(page);
            await profile_open(page);

            await page.locator('#p-avatar-file').setInputFiles(photo.file);
            await page.locator('#p-save').click();
            await expect(page.locator('#p-save-error-msg')).toHaveText(photo.refusal);
            expect(await page.locator('#p-avatar-file').evaluate(v => v.files.length)).toBe(0);
            await expect(page.locator('#p-avatar img')).toHaveCount(0);

            await page.locator('#p-name').fill('Ann Lee');
            await page.locator('#p-save').click();
            await expect(page.locator('#p-save-ok')).toBeVisible();
            await expect(page.locator('#p-save-error')).toBeHidden();
            const status = await (await page.request.get('/auth/status')).json();
            expect(status.display_name).toBe('Ann Lee');
            expect(status.avatar_url).toBe(null);
        });
    }

    for (const form of FORMS_WITH_BANNERS) {

        test(`${form.name}: a refusal within 3 s of "${form.ok_text}" stands alone`, async function ({page}) {
            await page.clock.install();
            await sign_up_with_primary(page);
            await profile_open(page);
            await page.clock.pauseAt(Date.now() + 1000);

            await form.save(page, 1);
            await expect(page.locator(form.ok)).toBeVisible();
            await expect(page.locator(form.ok)).toHaveText(form.ok_text);
            await page.clock.runFor(1000);
            await form.save_refused(page);
            await expect(page.locator(form.error)).toHaveText(form.refusal);
            await expect(page.locator(form.ok)).toBeHidden();
        });

        test(`${form.name}: "${form.ok_text}" right after a refusal stands alone`, async function ({page}) {
            await sign_up_with_primary(page);
            await profile_open(page);

            await form.save_refused(page);
            await expect(page.locator(form.error)).toHaveText(form.refusal);
            await form.save(page, 1);
            await expect(page.locator(form.ok)).toBeVisible();
            await expect(page.locator(form.ok)).toHaveText(form.ok_text);
            await expect(page.locator(form.error)).toBeHidden();
        });

        test(`${form.name}: a second save within 3 s keeps its "${form.ok_text}" its own 3 s`, async function ({page}) {
            await page.clock.install();
            await sign_up_with_primary(page);
            await profile_open(page);
            await page.clock.pauseAt(Date.now() + 1000);

            await form.save(page, 1);
            await expect(page.locator(form.ok)).toBeVisible();
            await page.clock.runFor(2000);
            await form.save(page, 2);
            await expect(page.locator(form.ok)).toBeVisible();
            await page.clock.runFor(1500);
            await expect(page.locator(form.ok)).toBeVisible();
            await page.clock.runFor(1600);
            await expect(page.locator(form.ok)).toBeHidden();
        });
    }

    for (const width of [320, 1280]) {

        test(`${width}px: a refusal of three lines and the form around it do not overlap`, async function ({page}) {
            await page.setViewportSize({width, height: 900});
            await sign_up_with_primary(page);
            await profile_open(page);
            await page.route('**/auth/profile', function (route) {
                if (route.request().method() !== 'POST') {
                    return route.continue();
                }
                const error = 'An account already uses this address and never confirmed it. Yours? Sign in with its password and confirm the address. Not yours? Start a new account: that one is removed.';
                return route.fulfill({status: 409, contentType: 'application/json', body: JSON.stringify({error, ask_not_mine: null})});
            });

            await page.locator('#p-name').fill('Ann Lee');
            await page.locator('#p-save').click();
            await expect(page.locator('#p-save-error')).toBeVisible();
            await expect(page.locator('#p-save-ok')).toBeHidden();

            const boxes = {};
            for (const selector of ['#p-name', '#p-save-error', '#p-save']) {
                boxes[selector] = await page.locator(selector).boundingBox();
            }
            expect(boxes['#p-save-error'].y).toBeGreaterThanOrEqual(boxes['#p-name'].y + boxes['#p-name'].height);
            expect(boxes['#p-save'].y).toBeGreaterThanOrEqual(boxes['#p-save-error'].y + boxes['#p-save-error'].height);
            expect(boxes['#p-save-error'].x + boxes['#p-save-error'].width).toBeLessThanOrEqual(width);
            const icon = await page.locator('#p-save-error svg').boundingBox();
            expect(icon.y).toBeLessThan(boxes['#p-save-error'].y + 20);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        });
    }

});

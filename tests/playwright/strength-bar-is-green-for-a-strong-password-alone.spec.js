const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// The bar under a new password counted its characters alone: password123 and
// ten letters "a" were green. See
// tests/api/stories/strength_bar_is_green_for_a_strong_password_alone.md.
const TOO_SHORT = ['weak', 'Too short'];
const EASY = ['weak', 'Easy to guess'];
const FAIR = ['fair', 'Could be stronger'];
const STRONG = ['strong', 'Strong'];

test.describe('the bar under a new password', function () {

    async function open(page, path) {
        await page.route('**/auth/password-reset/confirm/open?*', v => v.fulfill({json: {}}));
        await page.goto(path);
        await expect(page.locator('#preloader')).toHaveCount(0);
    }

    async function expect_bar(page, id, [level, word]) {
        await expect(page.locator(`#${id}`)).toHaveClass(level ? `strength-fill ${level}` : /^strength-fill ?$/);
        await expect(page.locator(`#${id}-word`)).toHaveText(word);
    }

    for (const [password, expected] of [
        ['pass', TOO_SHORT],
        ['password123', EASY],
        ['P@ssw0rd2026!', EASY],
        ['Adm1nistrator', EASY],
        ['Summer2026!!', EASY],
        ['iloveyou-iloveyou', EASY],
        ['aaaaaaaaaaaaaaaa', EASY],
        ['abcabcabcabcabcabc', EASY],
        ['Qwertyuiop[]', EASY],
        ['1234567890123456', EASY],
        ['0987654321', EASY],
        ['bobbytables-1990', EASY],
        ['mountain lake', FAIR],
        ['mountainlake', FAIR],
        ['x7Kq!2vR', FAIR],
        ['x7Kq!2vRm9Zt', STRONG],
        ['hibdyx-xyqgyB-0fyhgu', STRONG],
        ['correct horse battery staple', STRONG],
        ['синяя корова летит', STRONG],
    ]) {
        test(`${password}: ${expected[1]}`, async function ({page}) {
            await open(page, '/auth/sign-up');
            await page.locator('#su-email').fill('bobby@authwall.test');
            await page.locator('#su-user').fill('bobbytables');
            await page.locator('#su-pass').fill(password);
            await expect_bar(page, 'su-strength', expected);
        });
    }

    for (const [name, path, field, bar, is_signed_in] of [
        ['sign-up', '/auth/sign-up', '#su-pass', 'su-strength', false],
        ['a new password by a reset link', '/auth/password-reset/confirm?token=works', '#rc-pass', 'rc-strength', false],
        ['the profile', '/auth/profile', '#p-newpass', 'p-strength', true],
    ]) {
        test(`${name}: empty at first, green at the last of twelve characters, empty again`, async function ({page}) {
            if (is_signed_in) {
                await sign_up_with_primary(page);
            }
            await open(page, path);
            await expect_bar(page, bar, ['', '']);

            const levels = [];
            for (const char of 'x7Kq!2vRm9Zt') {
                await page.locator(field).press(char);
                levels.push((await page.locator(`#${bar}`).getAttribute('class')).replace('strength-fill ', ''));
            }
            expect(levels).toEqual([...Array(7).fill('weak'), ...Array(4).fill('fair'), 'strong']);

            await page.locator(field).fill('');
            await expect_bar(page, bar, ['', '']);
        });
    }

    test('a name typed after the password that holds it makes it easy to guess', async function ({page}) {
        await open(page, '/auth/sign-up');
        await page.locator('#su-pass').fill('Penelope-1984');
        await expect_bar(page, 'su-strength', FAIR);
        await page.locator('#su-user').fill('penelope');
        await expect_bar(page, 'su-strength', EASY);
    });

    test('a password saved on the profile leaves an empty bar', async function ({page}) {
        await sign_up_with_primary(page);
        await open(page, '/auth/profile');
        await page.locator('#p-curpass').fill('pass1234');
        await page.locator('#p-newpass').fill('x7Kq!2vRm9Zt');
        await page.locator('#p-newpass2').fill('x7Kq!2vRm9Zt');
        await expect_bar(page, 'p-strength', STRONG);
        await page.locator('#p-chpw').click();
        await expect(page.getByTestId('profile-password-ok')).toHaveText('Password updated.');
        await expect_bar(page, 'p-strength', ['', '']);
    });

    for (const width of [320, 760]) {
        test(`${width}px: the word stands beside the least length, on one line`, async function ({page}) {
            await page.setViewportSize({width, height: 900});
            await page.route('**/auth/status', async function (route) {
                const response = await route.fetch();
                const status = await response.json();
                status.flows.password.min_password_length = 12;
                await route.fulfill({response, json: status});
            });
            await open(page, '/auth/sign-up');
            await page.locator('#su-pass').fill('mountainlake');
            await expect_bar(page, 'su-strength', FAIR);

            const field = await page.locator('#su-pass').boundingBox();
            const least = await page.locator('#su-pass-min').boundingBox();
            const word = await page.locator('#su-strength-word').boundingBox();
            expect(word.x).toBeGreaterThanOrEqual(least.x + least.width);
            expect(word.x + word.width).toBeLessThanOrEqual(field.x + field.width + 0.5);
            expect(word.height).toBeLessThan(24);
            expect(least.height).toBeLessThan(24);
        });
    }

});

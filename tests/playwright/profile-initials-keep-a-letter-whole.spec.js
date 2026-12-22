const {expect, test} = require('@playwright/test');

// The avatar with no photo shows the first letter of the first two words of
// the name. A word that starts with an emoji, a flag or an accented letter
// showed half of it, a broken character: "А\ud83d" for "Анна 🙂". See
// tests/api/stories/profile_initials_keep_a_letter_whole.md.
test.describe('profile initials', function () {

    async function account_sign_up(page) {
        const username = `in${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const status = await (await page.request.get('/auth/status')).json();
        await page.request.post('/auth/sign-up', {form: {username, password: 'pass1234', password_confirm: 'pass1234', _csrf: status.csrf_token}});
    }

    test('keep each letter whole', async function ({page}) {
        await account_sign_up(page);
        await page.goto('/auth/profile');
        await expect(page.locator('#preloader')).toHaveCount(0);
        for (const [name, shown] of [
            ['Анна 🙂', 'А🙂'],
            ['🙂 Анна', '🙂А'],
            ['🇲🇩 Ion', '🇲🇩I'],
            ['👨‍👩‍👧 Family', '👨‍👩‍👧F'],
            ['émile zola', 'ÉZ'],
            ['Wolfgang Amadeus Mozart', 'WA'],
        ]) {
            await page.locator('#p-name').fill(name);
            await page.locator('#p-save').click();
            await expect(page.locator('#p-display-name')).toHaveText(name);
            await expect(page.locator('#p-avatar')).toHaveText(shown);
        }
    });

    // Safari before 14.1, an iPad's with iOS 12: the profile opens there too.
    test('are shown by a browser with no Intl.Segmenter', async function ({page}) {
        await page.addInitScript(() => delete Intl.Segmenter);
        await account_sign_up(page);
        await page.goto('/auth/profile');
        await expect(page.locator('#preloader')).toHaveCount(0);
        for (const [name, shown] of [
            ['Анна 🙂', 'А🙂'],
            ['Wolfgang Amadeus Mozart', 'WA'],
        ]) {
            await page.locator('#p-name').fill(name);
            await page.locator('#p-save').click();
            await expect(page.locator('#p-display-name')).toHaveText(name);
            await expect(page.locator('#p-avatar')).toHaveText(shown);
        }
    });

});

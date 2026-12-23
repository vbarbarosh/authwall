const {test, expect} = require('@playwright/test');

// A mailed code is copied out of the letter and pasted into its first box:
// whatever came along with it, each digit is in a box of its own.
test.describe('a mailed code is pasted', function () {

    for (const {name, text} of [
        {name: 'six digits', text: '123456'},
        {name: 'in two groups', text: '123 456'},
        {name: 'with its words', text: 'Your code: 123456.'},
        {name: 'more digits than boxes', text: '1234567'},
    ]) {
        test(`${name}: a digit a box, ready to send`, async function ({page}) {
            const boxes = await code_paste(page, text, 0);
            expect(await boxes.evaluateAll(v => v.map(vv => vv.value))).toEqual(['1', '2', '3', '4', '5', '6']);
            await expect(boxes.last()).toBeFocused();

            const sent = page.waitForRequest(v => (v.method() === 'POST') && (new URL(v.url()).pathname === '/auth/magic-link/confirm'));
            await page.keyboard.press('Enter');
            expect(new URLSearchParams((await sent).postData()).get('code')).toBe('123456');
        });
    }

    test('a part of it goes on from its box, and typing goes on after it', async function ({page}) {
        const boxes = await code_paste(page, '34', 2);
        expect(await boxes.evaluateAll(v => v.map(vv => vv.value))).toEqual(['', '', '3', '4', '', '']);
        await expect(boxes.nth(4)).toBeFocused();
    });

    test('a text with no digit changes nothing', async function ({page}) {
        const boxes = await code_paste(page, 'sign in', 0);
        expect(await boxes.evaluateAll(v => v.map(vv => vv.value))).toEqual(['', '', '', '', '', '']);
        await expect(boxes.first()).toBeFocused();
    });

});

// The text copied out of a field, as out of the letter, then pasted into the
// box numbered `at` of the page a sign-in code is typed on.
async function code_paste(page, text, at)
{
    await page.goto('/auth/sign-in');
    await page.getByTestId('signin-username').fill(text);
    await page.getByTestId('signin-username').selectText();
    await page.keyboard.press('ControlOrMeta+C');

    await page.goto('/auth/magic-link/confirm');
    const boxes = page.getByTestId('magic-confirm-view').locator('.otp-input');
    await expect(boxes).toHaveCount(6);
    await boxes.nth(at).click();
    await page.keyboard.press('ControlOrMeta+V');
    return boxes;
}

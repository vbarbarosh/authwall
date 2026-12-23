const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// The forms a mailed code is typed in, each with its boxes, and what sends
// the code: a form asks for one that was sent.
const CODE_FORMS = [
    {name: 'a magic link\'s code', path: '/auth/magic-link/confirm', boxes: '#mc-code .otp-input', code_send: null},
    {name: 'a confirmation\'s code', path: '/auth/confirm', boxes: '#cf-code .otp-input', code_send: confirm_code_send},
    {name: 'an address\'s code', path: '/auth/email-verify/sent', boxes: '#ev-code-otp .otp-input', code_send: address_code_send},
];

// Safari offers a code that came by mail or message on a field named for one
// (WCAG 1.3.5, AW-200), and one tap types it whole where the focus is. The
// first box takes all of it: a box of one digit kept the first alone. No
// browser of the suite offers one, so the test types it the same way.
test.describe('a mailed code filled in whole', function () {

    for (const {name, path, boxes, code_send} of CODE_FORMS) {
        test(`${name} goes over the boxes`, async function ({page}) {
            if (code_send) {
                await code_send(page);
            }
            await page_open(page, path);
            const first = page.locator(boxes).first();
            await expect(first).toHaveAttribute('autocomplete', 'one-time-code');
            await first.focus();
            await page.keyboard.insertText('482913');
            expect(await boxes_read(page, boxes)).toEqual(['4', '8', '2', '9', '1', '3']);
            await expect(page.locator(boxes).last()).toBeFocused();
        });
    }

    // The first box takes six digits now, and still holds one.
    test('a digit typed over the first one takes its place, a letter does nothing', async function ({page}) {
        await page_open(page, '/auth/magic-link/confirm');
        const boxes = '#mc-code .otp-input';
        await page.locator(boxes).first().focus();
        await page.keyboard.type('123456');
        expect(await boxes_read(page, boxes)).toEqual(['1', '2', '3', '4', '5', '6']);
        await page.locator(boxes).first().focus();
        await page.keyboard.type('9');
        expect(await boxes_read(page, boxes)).toEqual(['9', '2', '3', '4', '5', '6']);
        await page.locator(boxes).first().focus();
        await page.keyboard.type('x');
        expect(await boxes_read(page, boxes)).toEqual(['9', '2', '3', '4', '5', '6']);
    });

});

// Signed in, a code asked for to confirm it is them.
async function confirm_code_send(page)
{
    await sign_up_with_primary(page);
    const {csrf_token} = await (await page.request.get('/auth/status')).json();
    await page.request.post('/auth/confirm/request', {form: {_csrf: csrf_token}});
}

// Signed up with an address still to confirm: its code went out with that.
async function address_code_send(page)
{
    await sign_up_with_primary(page, {primary: false});
}

// Opens a page and waits for it to be drawn: the preloader faded and gone.
async function page_open(page, path)
{
    await page.goto(path);
    await expect(page.locator('#preloader')).toHaveCount(0);
}

async function boxes_read(page, boxes)
{
    return page.locator(boxes).evaluateAll(v => v.map(vv => vv.value));
}

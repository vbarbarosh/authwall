const open_e2e_db = require('./open_e2e_db');
const sign_up_with_primary = require('./sign_up_with_primary');
const {expect, test} = require('@playwright/test');

const SECOND = 1000;
const MINUTE = 60*SECOND;

const REQUEST = '/auth/confirm/request';

// The confirm page said "Enter the code we sent to ann@…" with none sent,
// its button said nothing of what a press did, and three quick presses sent
// three codes, of which one worked. See
// tests/api/stories/confirm_page_asks_only_for_a_code_that_was_sent.md.
test.describe('the confirm page asks only for a code that was sent', function () {

    test('opened by its address, it offers to send one; pressed three times, it sends one and asks for it', async function ({page}) {
        const {email, user_id} = await sign_up_with_primary(page);
        await page_open(page, '/auth/confirm');
        await expect(page.getByText(`We can send a code to ${email}.`)).toBeVisible();
        await expect(page.getByTestId('confirm-code')).toBeHidden();
        await expect(page.getByTestId('confirm-code-submit')).toBeHidden();
        await expect(page.getByTestId('confirm-send')).toBeHidden();

        const held = await posts_hold(page, REQUEST);
        const send = page.getByTestId('confirm-send-first');
        await expect(send).toHaveText('Send a code');
        await presses_make(send, 3);
        await expect(send).toHaveText('Please wait…');
        await expect(send).toBeDisabled();
        held.release();

        await expect(page.getByRole('group', {name: `Enter the code we sent to ${email}.`})).toBeVisible();
        await expect(page.getByRole('textbox', {name: 'Digit 1 of 6'})).toBeFocused();
        await expect(page.getByText(/^Send a new one in (1 minute|\d+ seconds?)\.$/)).toBeVisible();
        await expect(send).toBeHidden();
        expect(held.count).toBe(1);
        expect(await codes_count(user_id)).toBe(1);
    });

    test('the next one is offered when its minute is over; it takes the place of the digits typed', async function ({page}) {
        const {email, user_id} = await sign_up_with_primary(page);
        await page.clock.install();
        await address_remove(page);
        const boxes = page.getByTestId('confirm-code').getByRole('textbox');
        await expect(boxes.first()).toBeVisible();
        await expect(page.getByTestId('confirm-send')).toBeHidden();

        await boxes.nth(0).fill('1');
        await boxes.nth(1).fill('2');
        await codes_age(user_id, MINUTE);
        await page.clock.runFor(MINUTE);
        const held = await posts_hold(page, REQUEST);
        const send = page.getByTestId('confirm-send');
        await expect(send).toHaveText('Send a new code');
        await presses_make(send, 3);
        await expect(send).toHaveText('Please wait…');

        // The page counts on while the answer is away, and its button stays busy.
        await page.clock.runFor(3*SECOND);
        await expect(send).toBeDisabled();
        held.release();

        await expect(page.getByRole('group', {name: `Enter the new code we sent to ${email}.`})).toBeVisible();
        await expect(boxes.first()).toBeFocused();
        expect(await boxes.evaluateAll(v => v.map(vv => vv.value).join(''))).toBe('');
        await expect(send).toBeHidden();
        expect(held.count).toBe(1);
        expect(await codes_count(user_id)).toBe(2);
    });

    test('a code past its time under the reader\'s eyes: the page offers a new one', async function ({page}) {
        const {email} = await sign_up_with_primary(page);
        await page.clock.install();
        await address_remove(page);
        await expect(page.getByTestId('confirm-code')).toBeVisible();
        await page.clock.runFor(10*MINUTE);
        await expect(page.getByTestId('confirm-code')).toBeHidden();
        await expect(page.getByText(`We can send a code to ${email}.`)).toBeVisible();
        await expect(page.getByTestId('confirm-send-first')).toBeEnabled();
    });

    test('a code sent for another action: this one waits out the minute, and says so', async function ({page}) {
        const {user_id} = await sign_up_with_primary(page);
        await page_open(page, '/auth/profile');
        await page.getByTestId('profile-remove-confirm').fill('DELETE');
        await page.getByTestId('profile-remove-account').click();
        await expect(page.getByTestId('confirm-view')).toBeVisible();
        await page.clock.install();
        await address_remove(page);
        const send = page.getByTestId('confirm-send-first');
        await expect(send).toBeDisabled();
        await expect(send).toHaveText(/^Send a code in (1 minute|\d+ seconds?)$/);

        await codes_age(user_id, MINUTE);
        await page.clock.runFor(MINUTE);
        await expect(send).toHaveText('Send a code');
        await send.click();
        await expect(page.getByTestId('confirm-code')).toBeVisible();
        expect(await codes_count(user_id)).toBe(2);
    });

    test('a send refused is told, and its button comes back', async function ({page}) {
        await sign_up_with_primary(page);
        await page_open(page, '/auth/confirm');
        await page.route(v => v.pathname === REQUEST, v => v.fulfill({status: 429, json: {error: 'Too many requests, please try again later'}}));
        const send = page.getByTestId('confirm-send-first');
        await send.click();
        await expect(page.getByRole('alert')).toHaveText('Too many requests, please try again later');
        await expect(send).toBeEnabled();
        await expect(send).toHaveText('Send a code');
        await expect(page.getByTestId('confirm-code')).toBeHidden();
    });

    // One sent meanwhile, by another tab: the wait the press met is shown.
    test('a send that meets the minute shows it', async function ({page, context}) {
        await sign_up_with_primary(page);
        await page_open(page, '/auth/confirm');
        const other = await context.newPage();
        await page_open(other, '/auth/confirm');
        await other.getByTestId('confirm-send-first').click();
        await expect(other.getByTestId('confirm-code')).toBeVisible();

        await page.getByTestId('confirm-send-first').click();
        await expect(page.getByRole('alert')).toHaveText('Code already sent, please wait');
        await expect(page.getByTestId('confirm-code')).toBeVisible();
        await expect(page.getByTestId('confirm-send')).toBeHidden();
    });

    // The longest address, on a small phone and a wide window.
    for (const width of [320, 1280]) {
        test(`each state fits its card with the longest address, ${width} wide`, async function ({page}) {
            await page.setViewportSize({width, height: 900});
            const {email, user_id} = await sign_up_with_primary(page, {address_length: 78});
            await page_open(page, '/auth/confirm');
            await expect(page.getByText(`We can send a code to ${email}.`)).toBeVisible();
            expect(await outside_card_find(page)).toEqual([]);

            await page.getByTestId('confirm-send-first').click();
            await expect(page.getByTestId('confirm-code')).toBeVisible();
            expect(await outside_card_find(page)).toEqual([]);

            await codes_age(user_id, MINUTE);
            await page_open(page, '/auth/confirm');
            await expect(page.getByTestId('confirm-send')).toBeVisible();
            expect(await outside_card_find(page)).toEqual([]);
        });
    }

});

async function page_open(page, path)
{
    await page.goto(path);
    await expect(page.locator('#preloader')).toHaveCount(0);
}

// Removing an address needs the owner: the confirm view opens, and a code is
// mailed for it.
async function address_remove(page)
{
    await page_open(page, '/auth/profile');
    await page.getByTestId('profile-connections').getByRole('button', {name: 'Remove'}).click();
    await expect(page.getByTestId('confirm-reason')).toContainText('needs the owner');
}

// Presses in one go, before the page can answer any.
async function presses_make(button, count)
{
    await button.evaluate(click_times, count);

    function click_times(el, n) {
        for (let i = 0; i < n; i++) {
            el.click();
        }
    }
}

// The posts to a path wait until released, counted as they leave.
async function posts_hold(page, path)
{
    let release = null;

    const gate = new Promise(function (resolve) {
        release = resolve;
    });
    const out = {count: 0, release};
    await page.route(v => v.pathname === path, async function (route) {
        out.count += 1;
        await gate;
        await route.fallback();
    });
    return out;
}

async function codes_count(user_id)
{
    await using db = open_e2e_db();
    const {n} = await db('confirm_codes').where({user_id}).count({n: '*'}).first();
    return Number(n);
}

// The codes mailed so far, as if they had left that much earlier, and a
// second more: MySQL keeps a time to the second, rounded, so a code just
// mailed can be ahead of the clock.
async function codes_age(user_id, ms)
{
    await using db = open_e2e_db();
    for (const {id, created_at} of await db('confirm_codes').where({user_id})) {
        await db('confirm_codes').where({id}).update({created_at: new Date(new Date(created_at).getTime() - ms - SECOND)});
    }
}

// The texts and controls of the view that stand past the sides of its card.
async function outside_card_find(page)
{
    return page.getByTestId('confirm-view').evaluate(function (view) {
        const card = view.querySelector('.card').getBoundingClientRect();
        const out = [];
        for (const el of view.querySelectorAll('p, button, input, a, strong')) {
            const {left, right} = el.getBoundingClientRect();
            const is_cut = (el.scrollWidth > el.clientWidth + 1) && (el.clientWidth > 0);
            if ((el.offsetParent !== null) && ((left < card.left) || (right > card.right) || is_cut)) {
                out.push(el.id || el.textContent.trim().slice(0, 40));
            }
        }
        return out;
    });
}

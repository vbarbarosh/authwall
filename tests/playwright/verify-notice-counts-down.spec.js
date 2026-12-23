const sign_up_with_primary = require('./sign_up_with_primary');
const {expect, test} = require('@playwright/test');

const SECOND = 1000;
const MINUTE = 60*SECOND;

// A time to come: the clock the test sets runs from the page's own second.
const SENT_AT = new Date('2030-01-15T09:00:00.000Z').getTime();

// The notice counts down to when its letter stops working and to when
// another one can be asked. It read "in 51 second" and "in 21 minute", and
// of a letter past its time, "They expire in now." (AW-164).
test.describe('the verify notice counts down', function () {

    test.beforeEach(async function ({page}) {
        await sign_up_with_primary(page, {primary: false});
        await page.route(v => v.pathname === '/auth/status', status_with_a_letter_sent);
        await page.clock.install({time: SENT_AT});
        await page.goto('/auth/email-verify/sent');
        await expect(page.locator('#preloader')).toHaveCount(0);
    });

    test('one second is a second, any other number is seconds', async function ({page}) {
        const texts = [];
        for (const left of [51, 41, 31, 21, 11, 2, 1]) {
            texts.push(await text_at(page, SENT_AT + MINUTE - left*SECOND, '#ev-resend-copy'));
        }
        expect(texts).toEqual(['51 seconds', '41 seconds', '31 seconds', '21 seconds', '11 seconds', '2 seconds', '1 second'].map(function (v) {
            return `Didn't get an email? Check your spam folder. Or request another email in ${v}.`;
        }));
        await page.clock.runFor(SECOND);
        await expect(page.getByRole('button', {name: 'request another email'})).toBeVisible();
    });

    test('its letter works for minutes, then seconds, and then has expired', async function ({page}) {
        const texts = [];
        for (const left of [21*MINUTE, 11*MINUTE, MINUTE, 51*SECOND, SECOND, 0, -MINUTE]) {
            texts.push(await text_at(page, SENT_AT + 30*MINUTE - left, '#ev-expires-copy'));
        }
        expect(texts).toEqual(['expire in 21 minutes', 'expire in 11 minutes', 'expire in 1 minute', 'expire in 51 seconds', 'expire in 1 second', 'have expired', 'have expired'].map(function (v) {
            return `We've sent verification instructions to your email address. They ${v}.`;
        }));
    });

});

// The words of a part of the page once its clock has come to a time.
async function text_at(page, time, selector)
{
    await page.clock.pauseAt(time);
    await page.clock.runFor(SECOND - 1);
    return (await page.locator(selector).textContent()).trim();
}

// A letter sent as the page opens: good for 30 minutes, another one asked a
// minute later.
async function status_with_a_letter_sent(route)
{
    const response = await route.fetch();
    const status = await response.json();
    status.confirm_email = {expires_at: new Date(SENT_AT + 30*MINUTE).toISOString(), resend_available_at: new Date(SENT_AT + MINUTE).toISOString()};
    await route.fulfill({response, json: status});
}

const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// The lengths a verification code may have in boxes, `code_length` of the
// settings; a longer one is typed in one field. The e2e server mails six
// digits: the other lengths are drawn from the status it answers.
const CODE_LENGTHS = [4, 5, 6, 7, 8, 9];
const WIDTHS = [320, 360, 480, 481, 1280];

// The card cuts off what is wider than itself: with nine digits the first
// box and the last were out of sight, and typing began in the second.
test.describe('the boxes of a code stay in their card', function () {

    for (const length of CODE_LENGTHS) {
        test(`${length} digits: each box whole, in its row, wide enough for its digit`, async function ({page}) {
            await sign_up_with_primary(page, {primary: false});
            await page.route(v => v.pathname === '/auth/status', async function (route) {
                const response = await route.fetch();
                const status = await response.json();
                status.flows.confirm_email.code_length = length;
                await route.fulfill({response, json: status});
            });
            await page.goto('/auth/email-verify/sent');
            const boxes = page.locator('#ev-code-otp .otp-input');
            await expect(boxes).toHaveCount(length);
            await boxes.first().focus();
            await page.keyboard.type('888888888'.slice(0, length));
            // A browser may lay the page out for its new width a moment after
            // the change.
            for (const width of WIDTHS) {
                await page.setViewportSize({width, height: 900});
                await expect.poll(() => boxes.evaluateAll(boxes_find_wrong), `${width} px wide`).toEqual([]);
            }
        });
    }

});

// The boxes out of the form's width, over the one before, or narrower than
// 20 px, which a digit and its box need.
function boxes_find_wrong(boxes)
{
    const row = boxes[0].closest('form').getBoundingClientRect();
    const out = [];
    for (const [i, box] of boxes.entries()) {
        const {left, right, width} = box.getBoundingClientRect();
        const previous_right = i ? boxes[i - 1].getBoundingClientRect().right : row.left;
        if ((left < previous_right - 0.5) || (right > row.right + 0.5) || (width < 20)) {
            out.push(`box ${i + 1}: ${left} to ${right}, the form ${row.left} to ${row.right}`);
        }
    }
    return out;
}

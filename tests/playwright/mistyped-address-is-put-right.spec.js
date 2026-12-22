const bcrypt = require('bcrypt');
const open_e2e_db = require('./open_e2e_db');
const random_uid_user_identity = require('../../src/helpers/random/random_uid_user_identity');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const {test, expect} = require('@playwright/test');

const MINUTE = 60*1000;

const PAGE = '/private/page';

// Dana signs up by email alone where a confirmed address is required, and
// mistypes it: both verify pages name the address and offer to change it,
// and the right one takes its place. The server's own part is
// tests/api/stories/mistyped_address_is_put_right_at_verify.test.js.
test.describe('Mistyped address is put right', function () {

    // The server that holds an account without a confirmed address.
    test.use({baseURL: 'http://localhost:3200'});

    test('from the typo to the app: the page names it, takes the right one, and its code opens the page asked', async function ({page}) {
        const {wrong, right} = make_addresses();
        await dana_signs_up(page, wrong);
        await expect(page.getByTestId('email-verify-sent-email')).toHaveText(wrong);

        await page.getByTestId('email-verify-sent-change-address').click();
        await expect(page.getByRole('heading', {name: 'Change your address'})).toBeVisible();
        await expect(page.getByTestId('email-verify-add-email')).toHaveValue(wrong);
        await page.getByTestId('email-verify-add-email').fill(right);
        await page.getByRole('button', {name: 'Send the link there'}).click();

        await expect(page.getByRole('heading', {name: 'Check your email'})).toBeVisible();
        await expect(page.getByTestId('email-verify-sent-email')).toHaveText(right);
        await code_type(page, right);
        await page.waitForURL(v => v.pathname === PAGE);
    });

    test('the profile\'s Change opens the same form, and a refusal stands under its field', async function ({page}) {
        const {wrong, right} = make_addresses();
        await dana_signs_up(page, wrong);
        await page.goto('/auth/profile');
        await page.getByTestId('email-change-open').click();
        await expect(page.getByRole('heading', {name: 'Change your address'})).toBeVisible();
        await expect(page.getByTestId('email-verify-add-email')).toHaveValue(wrong);

        // The address she has, sent again within its minute.
        await page.getByTestId('email-verify-add-submit').click();
        await expect(page.locator('#ev-error')).toHaveText('Verification email already sent, please wait');

        await page.getByTestId('email-verify-add-email').fill(right);
        await page.getByTestId('email-verify-add-submit').click();
        await expect(page.getByTestId('email-verify-sent-email')).toHaveText(right);
    });

    test('Back, Forward and a reload find each page as it was, with its return', async function ({page}) {
        const {wrong} = make_addresses();
        await dana_signs_up(page, wrong);
        await page.goto(urlmod('/auth/email-verify', {return: PAGE}));
        await expect(page.getByTestId('email-verify-email')).toHaveText(wrong);
        await page.getByTestId('email-verify-change-address').click();
        await expect(page.getByRole('heading', {name: 'Change your address'})).toBeVisible();
        expect(new URL(page.url()).searchParams.get('return')).toBe(PAGE);

        await page.goBack();
        await expect(page.getByRole('heading', {name: 'Verify your email'})).toBeVisible();
        await expect(page.getByTestId('email-verify-add-email')).toBeHidden();
        await page.goForward();
        await expect(page.getByRole('heading', {name: 'Change your address'})).toBeVisible();
        await page.reload();
        await expect(page.getByRole('heading', {name: 'Change your address'})).toBeVisible();
        await expect(page.getByTestId('email-verify-add-email')).toHaveValue(wrong);
    });

    test('a sign-in ten minutes old signs in again, comes back to the form, and changes it', async function ({page}) {
        const {wrong, right} = make_addresses();
        await dana_signs_up(page, wrong);
        await sessions_grow_old(wrong);
        await page.getByTestId('email-verify-sent-change-address').click();
        await page.getByTestId('email-verify-add-email').fill(right);
        await page.getByTestId('email-verify-add-submit').click();
        await expect(page.locator('#ev-error')).toHaveText('Sign in again before adding an email');

        await page.getByTestId('email-verify-sign-in-again').click();
        await page.waitForURL(v => v.pathname === '/auth/sign-in');
        await expect(page.getByTestId('signin-csrf')).toHaveValue(/.+/);
        await page.getByTestId('signin-username').fill(wrong);
        await page.getByTestId('signin-password').fill('danas-pass-1234');
        await page.getByTestId('signin-submit').click();

        await expect(page.getByRole('heading', {name: 'Change your address'})).toBeVisible();
        expect(new URL(page.url()).searchParams.get('return')).toBe(PAGE);
        await page.getByTestId('email-verify-add-email').fill(right);
        await page.getByTestId('email-verify-add-submit').click();
        await expect(page.getByTestId('email-verify-sent-email')).toHaveText(right);
        expect(new URL(page.url()).searchParams.get('return')).toBe(PAGE);
    });

    for (const width of [320, 1280]) {
        test(`${width}px: an address of 200 characters without a space wraps, and nothing lies on anything`, async function ({page}) {
            await page.setViewportSize({width, height: 900});
            const wrong = `${make_addresses().wrong.split('@')[0].padEnd(64, 'x')}@${'b'.repeat(63)}.${'c'.repeat(63)}.test`;
            await dana_signs_up(page, wrong);
            const sent = page.locator('[data-view="email-verify-sent"]');
            await expect(page.getByTestId('email-verify-sent-email')).toHaveText(wrong);
            await assert_stacked(page, sent, [sent.locator('h1'), page.locator('#ev-expires-copy'), page.getByTestId('email-verify-sent-change-address'), page.locator('#ev-code-label'), page.locator('#ev-code-submit')]);

            await page.goto('/auth/email-verify');
            const held = page.locator('[data-view="email-verify-req"]');
            await expect(page.getByTestId('email-verify-email')).toHaveText(wrong);
            await assert_stacked(page, held, [held.locator('h1:visible'), page.locator('#ev-send-copy'), page.getByTestId('email-verify-change-address'), page.locator('#ev-submit')]);
        });
    }

    test('an account that is not held sees the pages as they are, its address unnamed', async function ({page}) {
        const {wrong} = make_addresses();
        await page.goto('http://localhost:3000/auth/sign-up');
        await sign_up_form_send(page, wrong);
        await page.waitForURL(v => v.pathname !== '/auth/sign-up');

        await page.goto('http://localhost:3000/auth/email-verify/sent');
        await expect(page.locator('#ev-expires-copy')).toHaveText(/^We've sent verification instructions to your email address\. They expire in \d+ minutes?\.$/);
        await expect(page.getByTestId('email-verify-sent-change-address')).toBeHidden();
        await page.goto('http://localhost:3000/auth/email-verify?change=1');
        await expect(page.getByText('We\'ll send a one-time verification link to your email address.')).toBeVisible();
        await expect(page.getByTestId('email-verify-change-address')).toBeHidden();
        await page.goto('http://localhost:3000/auth/profile');
        await page.getByTestId('email-change-open').click();
        await expect(page.getByTestId('email-change-view')).toBeVisible();
    });

});

function make_addresses()
{
    const name = random_uid_user_identity().toLowerCase();
    return {wrong: `${name}@exmaple.test`, right: `${name}@example.test`};
}

// The sign-up form filled in and sent, from the app's page the person asked
// for: it lands on "Check your email".
async function dana_signs_up(page, email)
{
    await page.goto(urlmod('/auth/sign-up', {return: PAGE}));
    await sign_up_form_send(page, email);
    await expect(page.getByRole('heading', {name: 'Check your email'})).toBeVisible();
}

async function sign_up_form_send(page, email)
{
    await expect(page.locator('#preloader')).toHaveCount(0);
    await page.locator('#su-email').fill(email);
    await page.locator('#su-pass').fill('danas-pass-1234');
    await page.locator('#su-pass2').fill('danas-pass-1234');
    await page.locator('#su-submit').click();
}

async function sessions_grow_old(email)
{
    await using db = open_e2e_db();
    const {user_id} = await db('user_identities').where({type: 'email', value_normalized: email}).first();
    await db('sessions').where({user_id}).update({created_at: new Date(Date.now() - 20*MINUTE)});
}

// The e2e mailer delivers nothing: the mailed code is set to one the test knows.
async function code_type(page, email)
{
    await using db = open_e2e_db();
    const token = await db('email_verify_tokens').where({email_normalized: email}).orderBy('id', 'desc').first();
    await db('email_verify_tokens').where({id: token.id}).update({code_hash: await bcrypt.hash('123456', 4)});
    const inputs = page.locator('#ev-code-otp .otp-input');
    for (let i = 0; i < 6; ++i) {
        await inputs.nth(i).fill('123456'[i]);
    }
    await page.locator('#ev-code-submit').click();
}

// Each of the elements stands under the one before, inside the card, and the
// page does not scroll sideways.
async function assert_stacked(page, view, elements)
{
    const card = await view.locator('.card').boundingBox();
    let bottom = card.y;
    for (const element of elements) {
        const box = await element.boundingBox();
        expect(box.y).toBeGreaterThanOrEqual(bottom);
        expect(box.x).toBeGreaterThanOrEqual(card.x);
        expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
        bottom = box.y + box.height;
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

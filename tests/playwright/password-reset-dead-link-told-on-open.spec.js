const crypto = require('crypto');
const open_e2e_db = require('./open_e2e_db');
const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

const DEAD_LINK = `/auth/password-reset/confirm?token=${'ab'.repeat(32)}`;

// A password reset link that is used up, expired or mistyped opened the "Set
// new password" form as if it were good; the person typed a new password
// twice and only then read "Reset token already used" (or "Invalid reset
// token", "Reset token expired"). The other mailed links (sign-in, address
// confirmation, the two of an address change) say so when they open, before
// anything is typed. See tests/api/stories/dead_reset_link_says_so_as_it_opens.md.
test.describe('a dead password reset link', function () {

    // The link of a new account's reset, as its mail has it: the e2e mailer
    // delivers nothing.
    async function reset_link_insert(page, db) {
        const {user_id, email} = await sign_up_with_primary(page);
        await page.context().clearCookies();
        const token = crypto.randomBytes(32).toString('hex');
        const now = new Date();
        await db('password_reset_tokens').insert({
            user_id,
            token_hash: crypto.createHash('sha256').update(token).digest('base64url'),
            created_at: now,
            updated_at: now,
            expires_at: new Date(now.getTime() + 10*60*1000),
        });
        return {email, user_id, link: `/auth/password-reset/confirm?token=${token}`};
    }

    async function new_password_type(page, password) {
        await page.locator('#rc-pass').fill(password);
        await page.locator('#rc-pass2').fill(password);
        await page.locator('#rc-submit').click();
    }

    test('says so when it opens', async function ({page}) {
        await page.goto(DEAD_LINK);
        await expect(page.getByText(/invalid .*(link|token)|(link|token) .*(expired|already used)/i)).toBeVisible();
    });

    test('says so in place of the form, and leads to a new one', async function ({page}) {
        await page.goto(DEAD_LINK);
        await expect(page.getByTestId('reset-link-error')).toHaveText('Invalid or expired reset link');
        await expect(page.locator('#rc-form')).toBeHidden();
        await expect(page.getByText('Choose a new password for your account.')).toBeHidden();

        await page.getByRole('link', {name: 'Ask for a new link'}).click();
        await expect(page).toHaveURL('/auth/password-reset');
        await expect(page.getByRole('button', {name: 'Send reset link'})).toBeVisible();
        await expect(page.locator('#pr-email')).toHaveValue('');

        await page.goBack();
        await expect(page.getByTestId('reset-link-error')).toBeVisible();
        await expect(page.locator('#rc-form')).toBeHidden();
    });

    test('with no token in it says so too', async function ({page}) {
        await page.goto('/auth/password-reset/confirm');
        await expect(page.getByTestId('reset-link-error')).toHaveText('Missing token');
        await expect(page.locator('#rc-form')).toBeHidden();
    });

    test('never shows its form first, however late the answer', async function ({page}) {
        let answer;
        const answered = new Promise(v => answer = v);
        await page.route('**/auth/password-reset/confirm/open?*', async function (route) {
            await answered;
            await route.continue();
        });
        const status_read = page.waitForResponse('**/auth/status');
        await page.goto(DEAD_LINK);
        await status_read;
        await expect(page.locator('body')).toHaveClass(/loading/);
        answer();
        await expect(page.getByTestId('reset-link-error')).toBeVisible();
        await expect(page.locator('body')).not.toHaveClass(/loading/);
    });

    test('a link that works sets the password; opened again, it is dead', async function ({page}) {
        await using db = open_e2e_db();
        const {email, link} = await reset_link_insert(page, db);
        await page.goto(link);
        await expect(page.getByTestId('reset-link-dead')).toBeHidden();
        await new_password_type(page, 'new-pass-1234');
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await page.getByTestId('signin-username').fill(email);
        await page.getByTestId('signin-password').fill('new-pass-1234');
        await page.getByTestId('signin-submit').click();
        await page.waitForURL(v => !v.pathname.startsWith('/auth/sign-in'));
        expect((await (await page.request.get('/auth/status')).json()).authenticated).toBe(true);

        await page.goto(link);
        await expect(page.getByTestId('reset-link-error')).toHaveText('Invalid or expired reset link');
    });

    test('Back, once the new password is set, finds the link dead', async function ({page}) {
        await using db = open_e2e_db();
        const {link} = await reset_link_insert(page, db);
        await page.goto(link);
        await page.getByRole('link', {name: 'Back to sign in'}).filter({visible: true}).click();
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await page.goBack();
        await expect(page.locator('#rc-submit')).toBeVisible();

        await new_password_type(page, 'new-pass-1234');
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await page.goBack();
        await expect(page.getByTestId('reset-link-error')).toHaveText('Invalid or expired reset link');
        await expect(page.locator('#rc-form')).toBeHidden();
    });

    test('one that runs out while its form stands open says so on Update password', async function ({page}) {
        await using db = open_e2e_db();
        const {user_id, link} = await reset_link_insert(page, db);
        await page.goto(link);
        await new_password_type(page, 'short');
        await expect(page.locator('#rc-error-msg')).toHaveText('Password must be at least 8 characters');

        // The page asks the link again after a refusal, its button off till
        // the answer. On a busy machine the link ran out before that, and
        // the form was gone when the second password was typed.
        await expect(page.locator('#rc-submit')).toBeEnabled();
        await expect(page.getByTestId('reset-link-dead')).toBeHidden();

        await db('password_reset_tokens').where({user_id}).update({expires_at: new Date(Date.now() - 1000)});
        await new_password_type(page, 'new-pass-1234');
        await expect(page.getByTestId('reset-link-error')).toHaveText('Invalid or expired reset link');
        await expect(page.locator('#rc-form')).toBeHidden();
    });

    test('a link that could not be asked leaves the form', async function ({page}) {
        await page.route('**/auth/password-reset/confirm/open?*', v => v.abort());
        await page.goto(DEAD_LINK);
        await expect(page.locator('#rc-submit')).toBeVisible();
        await expect(page.getByTestId('reset-link-dead')).toBeHidden();

        await page.route('**/auth/password-reset/confirm/open?*', v => v.fulfill({status: 500, contentType: 'application/json', body: '{"error":"An error occurred"}'}));
        await page.goto(DEAD_LINK);
        await expect(page.locator('#rc-submit')).toBeVisible();
        await expect(page.getByTestId('reset-link-dead')).toBeHidden();
    });

    test('the demo bar shows the form as drawn', async function ({page}) {
        await page.goto(DEAD_LINK);
        await expect(page.getByTestId('reset-link-error')).toBeVisible();
        await page.getByRole('button', {name: 'Reset Confirm'}).click();
        await expect(page.locator('#rc-submit')).toBeVisible();
        await expect(page.getByTestId('reset-link-dead')).toBeHidden();
    });

    test('320px: the error and the button stay inside the card', async function ({page}) {
        await page.setViewportSize({width: 320, height: 640});
        await page.goto(DEAD_LINK);
        await expect(page.getByTestId('reset-link-error')).toBeVisible();
        const card = await page.locator('[data-view="pw-reset-confirm"] .card').boundingBox();
        for (const part of [page.getByTestId('reset-link-dead').getByRole('alert'), page.getByTestId('reset-link-ask')]) {
            const box = await part.boundingBox();
            expect(box.x).toBeGreaterThanOrEqual(card.x);
            expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });

});

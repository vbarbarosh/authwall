const {test, expect} = require('@playwright/test');

// An add refused for a sign-in ten minutes old or more, on an account held at
// the verify step, is answered "Sign in again before adding an email"; the
// form offers Sign in again under that answer, which signs out and opens
// sign-in, and sign-in comes back to the page. The e2e server holds no one
// (confirmation is not required there), so the add's refusal is the server's
// answer played to the page; the server's own part, the refusal and the way
// back through sign-in, is
// tests/api/stories/old_sign_in_signs_in_again_at_verify.test.js.
test.describe('Sign in again under a refused add', function () {

    const FORMS = {
        verify: {
            path: '/auth/email-verify?return=%2Fprivate%2Fpage',
            field: '#ev-add-email',
            submit: '#ev-add-submit',
            sign_in_again: 'email-verify-sign-in-again',
            error: '#ev-error',
            card: '[data-view="email-verify-req"] .card',
        },
        profile: {
            path: '/auth/profile',
            field: '#p-add-email-input',
            submit: '#p-add-email-submit',
            sign_in_again: 'profile-add-email-sign-in-again',
            error: '#p-add-email-error',
            card: '[data-view="profile"] .card',
        },
    };

    async function account_sign_up(page) {
        const username = `sa${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const status = await (await page.request.get('/auth/status')).json();
        await page.request.post('/auth/sign-up', {form: {username, password: 'pass1234', password_confirm: 'pass1234', _csrf: status.csrf_token}});
        return username;
    }

    // The next add gets `answer` from the server, as a held account's would.
    async function email_add_stub(page, answer) {
        let answered = false;
        await page.unroute('/auth/email/add**');
        await page.unroute('/auth/status');
        // The verify form's add carries the page's return.
        await page.route('/auth/email/add**', async function (route) {
            answered = true;
            await route.fulfill({status: 200, contentType: 'application/json', json: {}});
        });
        await page.route('/auth/status', async function (route) {
            const response = await route.fetch();
            const json = await response.json();
            if (answered) {
                answered = false;
                json.error = answer;
            }
            await route.fulfill({response, json});
        });
    }

    async function form_open(page, form) {
        const username = await account_sign_up(page);
        await page.goto(form.path);
        await expect(page.locator('#preloader')).toHaveCount(0);
        await expect(page.locator(form.field)).toBeVisible();
        return username;
    }

    async function form_add(page, form) {
        await page.locator(form.field).fill(`sa${Date.now().toString(36)}@authwall.test`);
        await page.locator(form.submit).click();
        await expect(page.locator(form.error)).toBeVisible();
    }

    for (const [name, form] of Object.entries(FORMS)) {

        for (const width of [320, 760]) {
            test(`${name}, ${width}px: the button stands under the answer, above the add`, async function ({page}) {
                await page.setViewportSize({width, height: 900});
                await form_open(page, form);
                await expect(page.getByTestId(form.sign_in_again)).toBeHidden();
                await email_add_stub(page, 'Sign in again before adding an email');
                await form_add(page, form);

                await expect(page.locator(form.error)).toHaveText('Sign in again before adding an email');
                const button = page.getByTestId(form.sign_in_again);
                await expect(button).toBeVisible();
                await expect(button).toHaveText('Sign in again');
                const card = await page.locator(form.card).boundingBox();
                const error = await page.locator(form.error).boundingBox();
                const box = await button.boundingBox();
                const submit = await page.locator(form.submit).boundingBox();
                expect(box.y).toBeGreaterThanOrEqual(error.y + error.height);
                expect(submit.y).toBeGreaterThanOrEqual(box.y + box.height);
                expect(box.x).toBeGreaterThanOrEqual(card.x);
                expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
                expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
            });
        }

        test(`${name}: Sign in again signs out, and sign-in comes back here`, async function ({page}) {
            const username = await form_open(page, form);
            await email_add_stub(page, 'Sign in again before adding an email');
            await form_add(page, form);
            await page.unroute('/auth/status');

            await page.getByTestId(form.sign_in_again).click();
            await page.waitForURL(v => v.pathname === '/auth/sign-in');
            expect(new URL(page.url()).searchParams.get('return')).toBe(form.path);
            expect((await (await page.request.get('/auth/status')).json()).authenticated).toBe(false);

            await expect(page.getByTestId('signin-csrf')).toHaveValue(/.+/);
            await page.getByTestId('signin-username').fill(username);
            await page.getByTestId('signin-password').fill('pass1234');
            await Promise.all([
                page.waitForURL(v => v.pathname !== '/auth/sign-in'),
                page.getByTestId('signin-submit').click(),
            ]);
            const back = new URL(page.url());
            expect(back.pathname + back.search).toBe(form.path);
            await expect(page.locator(form.field)).toBeVisible();
            await expect(page.getByTestId(form.sign_in_again)).toBeHidden();
        });

        test(`${name}: another answer offers no sign-in, and the next add takes the button away`, async function ({page}) {
            await form_open(page, form);
            await email_add_stub(page, 'Email already registered');
            await form_add(page, form);
            await expect(page.locator(form.error)).toHaveText('Email already registered');
            await expect(page.getByTestId(form.sign_in_again)).toBeHidden();

            await email_add_stub(page, 'Sign in again before adding an email');
            await form_add(page, form);
            await expect(page.getByTestId(form.sign_in_again)).toBeVisible();
            await page.locator(form.field).fill('');
            await page.locator(form.submit).click();
            await expect(page.locator(form.error)).toHaveText('Please enter your email address');
            await expect(page.getByTestId(form.sign_in_again)).toBeHidden();
        });

        test(`${name}: a sign-out that does not go through leaves the person signed in, and says so`, async function ({page}) {
            await form_open(page, form);
            await email_add_stub(page, 'Sign in again before adding an email');
            await form_add(page, form);
            await page.route('/auth/sign-out', v => v.abort());

            await page.getByTestId(form.sign_in_again).click();
            await expect(page.locator(form.error)).toHaveText('Authwall could not be reached: check the connection and try again');
            await expect(page.getByTestId(form.sign_in_again)).toBeEnabled();
            expect(new URL(page.url()).pathname).toBe(form.path.split('?')[0]);
            expect((await (await page.request.get('/auth/status')).json()).authenticated).toBe(true);
        });
    }

});

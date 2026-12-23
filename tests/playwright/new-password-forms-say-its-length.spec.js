const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// The forms that take a new password never said how long it must be: one of
// 10 characters filled the strength bar, was typed twice, and only then
// came back "Password must be at least 12 characters". See
// tests/api/stories/new_password_form_says_its_length.md.
const FORMS = [
    {name: 'sign-up', path: '/auth/sign-up', field: '#su-pass', repeat: '#su-pass2', submit: '#su-submit', error: '#su-error', strength: '#su-strength', post: '/auth/sign-up', others: {'#su-email': 'length@authwall.test', '#su-user': 'length'}},
    {name: 'a new password by a reset link', path: '/auth/password-reset/confirm?token=works', field: '#rc-pass', repeat: '#rc-pass2', submit: '#rc-submit', error: '#rc-error', strength: '#rc-strength', post: '/auth/password-reset/confirm', others: {}},
    {name: 'the profile', path: '/auth/profile', field: '#p-newpass', repeat: '#p-newpass2', submit: '#p-chpw', error: '#p-chpw-error', post: '/auth/change-password', others: {'#p-curpass': 'pass1234'}, is_signed_in: true},
];

test.describe('a form that takes a new password says how long it must be', function () {

    // The form open, on an Authwall whose minimum is `min`, and the posts it
    // makes: none of them reaches the server.
    async function open(page, form, min) {
        const out = [];
        if (form.is_signed_in) {
            await sign_up_with_primary(page);
        }
        await page.route('**/auth/status', async function (route) {
            const response = await route.fetch();
            const status = await response.json();
            status.flows.password.min_password_length = min;
            await route.fulfill({response, json: status});
        });
        await page.route('**/auth/password-reset/confirm/open?*', v => v.fulfill({json: {}}));
        await page.route(`**${form.post}`, async function (route) {
            if (route.request().method() !== 'POST') {
                await route.fallback();
                return;
            }
            out.push(new URLSearchParams(route.request().postData()).get('password'));
            await route.fulfill({status: 400, json: {error: 'Refused by the test'}});
        });
        await page.goto(form.path);
        await expect(page.locator('#preloader')).toHaveCount(0);
        return out;
    }

    async function type(page, form, password) {
        for (const [selector, value] of Object.entries(form.others)) {
            await page.locator(selector).fill(value);
        }
        await page.locator(form.field).fill(password);
        await page.locator(form.repeat).fill(password);
        await page.locator(form.submit).click();
    }

    for (const form of FORMS) {
        for (const min of [8, 12, 32]) {
            test(`${form.name}: at least ${min}, said before it is typed`, async function ({page}) {
                const posts = await open(page, form, min);
                const field = page.locator(form.field);
                const words = `At least ${min} characters`;
                await expect(page.getByText(words).filter({visible: true})).toHaveCount(1);
                await expect(field).toHaveAccessibleDescription(words);

                await type(page, form, 'x'.repeat(min - 1));
                await expect(page.locator(form.error)).toBeVisible();
                await expect(page.locator(form.error)).toHaveText(`Password must be at least ${min} characters`);
                await expect(field).toHaveAttribute('aria-invalid', 'true');
                expect(posts).toEqual([]);

                await type(page, form, 'x'.repeat(min));
                await expect(page.locator(form.error)).toHaveText('Refused by the test');
                expect(posts).toEqual(['x'.repeat(min)]);
                await expect(field).not.toHaveAttribute('aria-invalid');
                await expect(field).toHaveAccessibleDescription(words);
            });
        }
    }

    for (const form of FORMS.filter(v => v.strength)) {
        test(`${form.name}: the strength bar stays low under the minimum`, async function ({page}) {
            await open(page, form, 12);
            const bar = page.locator(form.strength);
            await page.locator(form.field).fill('x'.repeat(11));
            await expect(bar).toHaveClass('strength-fill weak');
            await page.locator(form.field).fill('x'.repeat(12));
            await expect(bar).toHaveClass('strength-fill strong');
            await page.locator(form.field).fill('');
            await expect(bar).toHaveClass('strength-fill ');
        });
    }

    test('with the minimum lowered to 4, five letters are weak still, and are taken', async function ({page}) {
        const posts = await open(page, FORMS[0], 4);
        await type(page, FORMS[0], 'abcde');
        await expect(page.locator('#su-strength')).toHaveClass('strength-fill weak');
        await expect(page.locator('#su-error')).toHaveText('Refused by the test');
        expect(posts).toEqual(['abcde']);
    });

    test('two that differ, the first too short: the length is told, on the first', async function ({page}) {
        await open(page, FORMS[0], 8);
        await page.locator('#su-email').fill('length@authwall.test');
        await page.locator('#su-pass').fill('short');
        await page.locator('#su-pass2').fill('shorter');
        await page.locator('#su-submit').click();
        await expect(page.locator('#su-error')).toHaveText('Password must be at least 8 characters');
        await expect(page.locator('#su-pass2')).not.toHaveAttribute('aria-invalid');
    });

});

const sign_up_apart = require('./sign_up_apart');
const {expect, test} = require('@playwright/test');

// A person types their name and a wrong password: the page answers "Invalid
// username or password", and the name they typed stays in its field, so only
// the password is typed again. The form posts itself, and the page is drawn
// afresh after the answer. See
// tests/api/stories/wrong_password_keeps_the_name_typed.md.
test.describe('sign-in after a wrong password', function () {

    async function sign_in_wrong(page, request) {
        const {username} = await sign_up_apart(request);
        await page.goto('/auth/sign-in');
        await expect(page.getByTestId('signin-csrf')).toHaveValue(/.+/);
        await page.getByTestId('signin-username').fill(username);
        await page.getByTestId('signin-password').fill('wrong-password');
        await page.getByTestId('signin-submit').click();
        await expect(page.getByTestId('signin-error')).toBeVisible();
        return username;
    }

    test('keeps the username typed, the password empty', async function ({page, request}) {
        const username = await sign_in_wrong(page, request);
        await expect(page.getByTestId('signin-username')).toHaveValue(username);
        await expect(page.getByTestId('signin-password')).toHaveValue('');
    });

    // A visit, not a reload: Firefox puts back on a reload whatever the
    // fields held, a name typed by hand too.
    test('keeps it for that one answer: the next visit starts empty', async function ({page, request}) {
        await sign_in_wrong(page, request);
        await page.goto('/auth/sign-in');
        await expect(page.getByTestId('signin-csrf')).toHaveValue(/.+/);
        await expect(page.getByTestId('signin-username')).toHaveValue('');
    });

    test('a browser that refuses storage answers the same, the field empty', async function ({page, request}) {
        await page.addInitScript(function () {
            Object.defineProperty(window, 'sessionStorage', {get() {
                throw new DOMException('The operation is insecure.', 'SecurityError');
            }});
        });
        await sign_in_wrong(page, request);
        await expect(page.locator('#preloader')).toHaveCount(0);
        await expect(page.getByTestId('signin-username')).toHaveValue('');
    });

});

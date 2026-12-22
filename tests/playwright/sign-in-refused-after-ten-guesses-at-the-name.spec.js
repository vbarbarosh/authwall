const sign_up_apart = require('./sign_up_apart');
const {expect, test} = require('@playwright/test');

// Ten wrong passwords at one name within the hour, from anywhere: the next
// password is refused uncompared, the right one too. The page says so in the
// words of the limit per address, keeps the name typed, and signs nobody in;
// a browser that signed in to the account before is not held. See
// tests/api/stories/password_guesses_at_one_name_stop_at_ten_an_hour.md and
// browser_that_signed_in_before_keeps_signing_in.md.
test.describe('sign-in after ten guesses at the name', function () {

    test('the right password is refused: try again later, the name kept, nobody signed in', async function ({page, request}) {
        const {username, password} = await sign_up_apart(request);
        await name_guess_ten(request, username);
        await sign_in_typed(page, username, password);

        await expect(page.getByTestId('signin-error')).toHaveText('Too many requests, please try again later');
        await expect(page).toHaveURL('http://localhost:3000/auth/sign-in');
        await expect(page.getByTestId('signin-username')).toHaveValue(username);
        await expect(page.getByTestId('signin-password')).toHaveValue('');
        const status = await (await page.request.get('/auth/status')).json();
        expect(status.authenticated).toBe(false);
    });

    // The browser signed in to the account before, and signed out: it keeps
    // the mark of that sign-in, and the guesses of others do not hold it.
    test('a browser that signed in before signs in all the same', async function ({page, request}) {
        const {username, password} = await sign_up_apart(request);
        await sign_in_typed(page, username, password);
        await expect(page).not.toHaveURL(/\/auth\/sign-in/);
        const {csrf_token} = await (await page.request.get('/auth/status')).json();
        await page.request.post('/auth/sign-out', {form: {_csrf: csrf_token}});
        expect((await (await page.request.get('/auth/status')).json()).authenticated).toBe(false);

        await name_guess_ten(request, username);
        await sign_in_typed(page, username, password);
        await expect(page).not.toHaveURL(/\/auth\/sign-in/);
        expect((await (await page.request.get('/auth/status')).json()).authenticated).toBe(true);
    });

});

// Ten wrong passwords for the name, from a client apart from the page's
// browser.
async function name_guess_ten(request, username)
{
    for (let i = 1; i <= 10; i++) {
        const {csrf_token} = await (await request.get('/auth/status')).json();
        await request.post('/auth/sign-in', {form: {username, password: `guess-${i}`, _csrf: csrf_token}});
    }
}

// The sign-in form filled and sent, as a person does.
async function sign_in_typed(page, username, password)
{
    await page.goto('/auth/sign-in');
    await expect(page.getByTestId('signin-csrf')).toHaveValue(/.+/);
    await page.getByTestId('signin-username').fill(username);
    await page.getByTestId('signin-password').fill(password);
    await page.getByTestId('signin-submit').click();
}

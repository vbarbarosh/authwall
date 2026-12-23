const open_e2e_db = require('./open_e2e_db');
const sign_up_apart = require('./sign_up_apart');
const {expect, test} = require('@playwright/test');

const PHOTO = {name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')};
const OTHER_ACCOUNT = 'Nothing was changed: another account is signed in here now, the one this page shows';

// The session a page was drawn in ends while the page stands open: a day
// passes without a use, or another tab signs in or out. Each of its forms
// then read "Invalid CSRF Token", and a second press on Ann's profile
// changed the account that had signed in since. See
// tests/api/stories/page_left_open_takes_its_new_session.md.
test.describe('a page left open while its session ends', function () {

    const visitor_forms = [
        {
            name: 'sign in',
            path: '/auth/sign-in',
            type: async function (page, ann) {
                await page.getByTestId('signin-username').fill(ann.username);
                await page.getByTestId('signin-password').fill(ann.password);
            },
            submit: '[data-testid=signin-submit]',
            landed: '/some/page',
        },
        {
            name: 'sign up',
            path: '/auth/sign-up',
            type: async function (page) {
                const username = `lo${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
                await page.locator('#su-email').fill(`${username}@authwall.test`);
                await page.locator('#su-user').fill(username);
                await page.locator('#su-pass').fill('pass1234');
                await page.locator('#su-pass2').fill('pass1234');
            },
            submit: '#su-submit',
            landed: '/some/page',
        },
        {
            name: 'a password reset',
            path: '/auth/password-reset',
            type: v => v.locator('#pr-email').fill('nobody@authwall.test'),
            submit: '#pr-submit',
            landed: '/auth/password-reset/sent',
        },
        {
            name: 'a magic link',
            path: '/auth/magic-link',
            type: v => v.locator('#ml-email').fill('nobody@authwall.test'),
            submit: '#ml-submit',
            landed: '/auth/magic-link/sent',
        },
    ];
    for (const form of visitor_forms) {
        test(`${form.name}: a day without a use, and the first press goes through`, async function ({page, request}) {
            const ann = await sign_up_apart(request);
            await page_open(page, `${form.path}?return=/some/page`);
            await form.type(page, ann);
            await session_expire(page);
            await page.locator(form.submit).click();
            await page.waitForURL(v => v.pathname === form.landed);
        });

        test(`${form.name}: signed in meanwhile in another tab, and the first press goes through`, async function ({page, request}) {
            const ann = await sign_up_apart(request);
            await page_open(page, `${form.path}?return=/some/page`);
            await form.type(page, ann);
            await sign_in(page, ann);
            await page.locator(form.submit).click();
            await page.waitForURL(v => v.pathname === form.landed);

            // Nor does a refusal wait in the session for the next page.
            await page_open(page, '/auth/profile');
            await expect(page.locator('#p-profile-error')).toBeHidden();
        });
    }

    // A browser that opens its tabs of yesterday at once: each asks for a
    // session of its own, and the browser keeps the last one.
    test('two tabs opened at once: the one whose session was not kept signs in', async function ({page, context, request}) {
        const ann = await sign_up_apart(request);
        await page_open(page, '/auth/sign-in?return=/some/page');
        await context.clearCookies();
        await page_open(await context.newPage(), '/auth/sign-in?return=/some/page');
        await page.getByTestId('signin-username').fill(ann.username);
        await page.getByTestId('signin-password').fill(ann.password);
        await page.getByTestId('signin-submit').click();
        await page.waitForURL(v => v.pathname === '/some/page');
    });

    // The form goes as it is, and Authwall answers it.
    test('sign in: with no answer about the session, the form still goes', async function ({page, request}) {
        const ann = await sign_up_apart(request);
        await page_open(page, '/auth/sign-in?return=/some/page');
        await page.getByTestId('signin-username').fill(ann.username);
        await page.getByTestId('signin-password').fill(ann.password);
        await page.route('**/auth/status', v => v.abort());
        await page.getByTestId('signin-submit').click();
        await page.waitForURL(v => v.pathname === '/some/page');
    });

    // A form's fields, and a file.
    const account_forms = [
        {
            name: 'a name',
            type: v => v.locator('#p-name').fill('Ann Lee'),
            done: v => expect(v.locator('#p-display-name')).toHaveText('Ann Lee'),
        },
        {
            name: 'a photo',
            type: v => v.locator('#p-avatar-file').setInputFiles(PHOTO),
            done: v => expect(v.getByRole('button', {name: 'Remove photo'})).toBeVisible(),
        },
    ];
    for (const form of account_forms) {
        test(`${form.name}: signed out and in again in another tab, and the first press goes through`, async function ({page, request}) {
            const ann = await sign_up_apart(request);
            await sign_in(page, ann);
            await page_open(page, '/auth/profile');
            await form.type(page);
            await sign_out(page);
            await sign_in(page, ann);
            await page.locator('#p-save').click();
            await form.done(page);
        });

        test(`${form.name}: with another account signed in since, nothing changes and the page shows that one`, async function ({page, playwright, baseURL, request}) {
            await using db = open_e2e_db();
            await using apart = await request_apart(playwright, baseURL);
            const ann = await sign_up_apart(request);
            const bob = await sign_up_apart(apart);
            await sign_in(page, ann);
            await page_open(page, '/auth/profile');
            await form.type(page);
            const before = await accounts_read(db, [ann, bob]);
            await sign_out(page);
            await sign_in(page, bob);
            await page.locator('#p-save').click();
            await expect(page.locator('#p-save-error-msg')).toHaveText(OTHER_ACCOUNT);
            await expect(page.locator('#p-uid')).toHaveText(bob.username);
            await expect(page.locator('#p-name')).toHaveValue('');
            expect(await page.locator('#p-avatar-file').inputValue()).toBe('');
            expect(await accounts_read(db, [ann, bob])).toEqual(before);
        });
    }

    test('what was typed or shown for the first account goes with it', async function ({page, playwright, baseURL, request}) {
        await using apart = await request_apart(playwright, baseURL);
        const ann = await sign_up_apart(request);
        const bob = await sign_up_apart(apart);
        await sign_in(page, ann);
        await page_open(page, '/auth/profile');
        await page.locator('#p-remove').click();
        await expect(page.locator('#p-remove-error-msg')).toHaveText('Type DELETE to remove account');
        await page.locator('#p-curpass').fill(ann.password);
        await page.locator('#p-newpass').fill('new-pass-1234');
        await page.locator('#p-newpass2').fill('new-pass-1234');
        await page.locator('#pat-token').evaluate(v => v.textContent = 'awp_shown_once');
        await sign_out(page);
        await sign_in(page, bob);
        await page.locator('#p-chpw').click();
        await expect(page.locator('#p-chpw-error-msg')).toHaveText(OTHER_ACCOUNT);
        for (const id of ['#p-curpass', '#p-newpass', '#p-newpass2']) {
            await expect(page.locator(id)).toHaveValue('');
        }
        await expect(page.locator('#pat-token')).toHaveText('');
        await expect(page.locator('#p-remove-error')).toBeHidden();

        // Both still sign in with the password they had.
        expect((await sign_in(page, ann)).authenticated).toBe(true);
        expect((await sign_in(page, bob)).authenticated).toBe(true);
    });

    // Signed out here, Ann's page is still in the tab, behind the sign-in
    // form that took its place.
    test('a sign-in typed after a sign-out keeps what was typed, whoever signed in since', async function ({page, playwright, baseURL, request}) {
        await using apart = await request_apart(playwright, baseURL);
        const ann = await sign_up_apart(request);
        const bob = await sign_up_apart(apart);
        await sign_in(page, ann);
        await page_open(page, '/auth/sign-out');
        await page.getByTestId('signout-submit').click();
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await page.getByTestId('signin-username').fill(ann.username);
        await page.getByTestId('signin-password').fill(ann.password);
        await sign_in(page, bob);
        await page.getByTestId('signin-submit').click();
        await page.waitForURL(v => v.pathname === '/');
        await page_open(page, '/auth/profile');
        await expect(page.locator('#p-uid')).toHaveText(ann.username);
    });

    test('Back to an account page shows whoever is signed in by then', async function ({page, playwright, baseURL, request}) {
        await using apart = await request_apart(playwright, baseURL);
        const ann = await sign_up_apart(request);
        const bob = await sign_up_apart(apart);
        await sign_in(page, ann);
        await page_open(page, '/auth/profile');
        await expect(page.locator('#p-uid')).toHaveText(ann.username);
        await page.evaluate(() => view_show('sessions'));
        await expect(page.getByTestId('sessions-view')).toBeVisible();
        await sign_out(page);
        await sign_in(page, bob);
        await page.goBack();
        await expect(page.getByTestId('profile-view')).toBeVisible();
        await expect(page.locator('#p-uid')).toHaveText(bob.username);
    });

    for (const [name, end] of [['signed out in another tab', sign_out], ['its session ended', session_expire]]) {
        test(`${name}: a save turns to sign-in, says why, and comes back`, async function ({page, request}) {
            const ann = await sign_up_apart(request);
            await sign_in(page, ann);
            await page_open(page, '/auth/profile');
            await page.locator('#p-name').fill('Ann Lee');
            await end(page);
            await page.locator('#p-save').click();
            await expect(page.getByTestId('signin-view')).toBeVisible();
            await expect(page.getByTestId('signin-error')).toHaveText('You are signed out: sign in to go on');
            await page.getByTestId('signin-username').fill(ann.username);
            await page.getByTestId('signin-password').fill(ann.password);
            await page.getByTestId('signin-submit').click();
            await expect(page).toHaveURL('/auth/profile');
            await expect(page.locator('#p-uid')).toHaveText(ann.username);
        });
    }

    test('320px: the longest sentence stays inside the card', async function ({page, playwright, baseURL, request}) {
        await page.setViewportSize({width: 320, height: 640});
        await using apart = await request_apart(playwright, baseURL);
        const ann = await sign_up_apart(request);
        const bob = await sign_up_apart(apart);
        await sign_in(page, ann);
        await page_open(page, '/auth/profile');
        await sign_out(page);
        await sign_in(page, bob);
        await page.locator('#p-save').click();
        await expect(page.locator('#p-save-error-msg')).toHaveText(OTHER_ACCOUNT);
        const error = await page.locator('#p-save-error').boundingBox();
        const message = await page.locator('#p-save-error-msg').boundingBox();
        expect(message.x + message.width).toBeLessThanOrEqual(error.x + error.width);
        expect(error.x + error.width).toBeLessThanOrEqual(320);
    });

});

// Opens a page and waits for it to be drawn, its session known.
async function page_open(page, path)
{
    await page.goto(path);
    await expect(page.locator('#preloader')).toHaveCount(0);
}

// What another tab of this browser posts, and the status after it.
async function post_apart(page, path, fields)
{
    const {csrf_token} = await (await page.request.get('/auth/status')).json();
    await page.request.post(path, {form: {...fields, _csrf: csrf_token}});
    return (await page.request.get('/auth/status')).json();
}

function sign_in(page, {username, password})
{
    return post_apart(page, '/auth/sign-in', {username, password});
}

function sign_out(page)
{
    return post_apart(page, '/auth/sign-out', {});
}

// This browser's session, as a day without a use leaves a visitor's.
async function session_expire(page)
{
    await using db = open_e2e_db();
    const cookie = (await page.context().cookies()).find(v => v.name === 'authwall.sid');
    const uid = decodeURIComponent(cookie.value).slice('s:'.length).split('.')[0];
    expect(await db('sessions').where({uid}).update({expires_at: new Date(Date.now() - 1000)})).toBe(1);
}

// Requests of a browser of their own.
async function request_apart(playwright, baseURL)
{
    const request = await playwright.request.newContext({baseURL});
    request[Symbol.asyncDispose] = function () {
        return request.dispose();
    };
    return request;
}

// What a form of the page could change on the accounts.
async function accounts_read(db, accounts)
{
    const out = [];
    for (const {username} of accounts) {
        const {user_id} = await db('user_identities').where({type: 'username', value: username}).first();
        const {display_name, avatar_url} = await db('users').where({id: user_id}).first();
        out.push({username, display_name, avatar_url});
    }
    return out;
}

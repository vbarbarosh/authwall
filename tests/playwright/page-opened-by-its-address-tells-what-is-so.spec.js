const crypto = require('crypto');
const open_e2e_db = require('./open_e2e_db');
const sign_up_with_primary = require('./sign_up_with_primary');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const {expect, test} = require('@playwright/test');

const SENTENCE = 'your account is locked. Call 555 0100 to unlock it';

const RESET = {opens: '/auth/password-reset', title: 'Reset your password'};
const MAGIC = {opens: '/auth/magic-link', title: 'Passwordless sign in'};
const VERIFY = {opens: '/auth/email-verify', title: 'Verify your email'};
const PROFILE = {opens: '/auth/profile', title: 'Your profile'};
const SIGN_IN = {opens: '/auth/sign-in', title: 'Welcome back'};
const SIGN_IN_THEN_PROFILE = {opens: '/auth/sign-in?return=%2Fauth%2Fprofile', title: 'Welcome back'};
const APP_PAGE = {opens: '/some/page', title: null};

// A link to a page of Authwall's opens it for anyone, whatever was done. It
// said "Email updated" where nothing was, "We've sent a password reset link"
// where none went, and a sentence of the sender's; and it offered a way in
// that is off. See
// tests/api/stories/page_opened_by_its_address_tells_what_is_so.md.
test.describe('a page opened by its address alone', function () {

    test('with nobody signed in, tells of nothing done', async function ({page}) {
        const opened_by_path = {
            '/auth/password-reset/sent': RESET,
            '/auth/magic-link/sent': MAGIC,
            '/auth/magic-link/sent?return=/some/page': {...MAGIC, opens: '/auth/magic-link?return=%2Fsome%2Fpage'},
            '/auth/email-verify': SIGN_IN,
            '/auth/email-verify/sent': SIGN_IN,
            '/auth/email-verify/sent?return=/some/page': {...SIGN_IN, opens: '/auth/sign-in?return=%2Fsome%2Fpage'},
            '/auth/email-verify/success': SIGN_IN_THEN_PROFILE,
            '/auth/email-change/approve/sent': SIGN_IN_THEN_PROFILE,
            '/auth/email-change/sent': SIGN_IN_THEN_PROFILE,
            '/auth/email-change/success': SIGN_IN_THEN_PROFILE,
        };
        expect(await pages_open(page, Object.keys(opened_by_path))).toEqual(opened_by_path);
    });

    test('with an account signed in, tells of nothing done', async function ({page}) {
        await sign_up_with_primary(page);
        const opened_by_path = {
            '/auth/password-reset/sent': RESET,
            '/auth/magic-link/sent': MAGIC,
            '/auth/email-verify': PROFILE,
            '/auth/email-verify?return=/some/page': APP_PAGE,
            '/auth/email-verify/sent': PROFILE,
            '/auth/email-verify/success': PROFILE,
            '/auth/email-change/approve/sent': PROFILE,
            '/auth/email-change/sent': PROFILE,
            '/auth/email-change/success': PROFILE,
        };
        expect(await pages_open(page, Object.keys(opened_by_path))).toEqual(opened_by_path);
    });

    // The server's own redirect leads there after a sign-up with a provider.
    test('the verify notice stands by a letter that was sent, and by no other', async function ({page}) {
        const {email} = await sign_up_with_primary(page, {primary: false});
        const sent = {'/auth/email-verify/sent': {opens: '/auth/email-verify/sent', title: 'Check your email'}};
        expect(await pages_open(page, Object.keys(sent))).toEqual(sent);

        await using db = open_e2e_db();
        await db('email_verify_tokens').where({email_normalized: email}).del();
        expect(await pages_open(page, Object.keys(sent))).toEqual({'/auth/email-verify/sent': VERIFY});
    });

    test('shows no sentence of the sender\'s, and takes an address into the form', async function ({page}) {
        await page_open(page, urlmod('/auth/magic-link/confirm', {email: SENTENCE}));
        await expect(page.getByTestId('magic-confirm-view')).toContainText('Enter the code from the email to your email.');
        for (const path of ['/auth/magic-link/sent', '/auth/magic-link']) {
            await page_open(page, urlmod(path, {email: SENTENCE}));
            await expect(page.getByTestId('magic-request-email')).toHaveValue('');
            await expect(page.getByTestId('magic-request-view')).not.toContainText('locked');
        }
        await page_open(page, urlmod('/auth/password-reset', {email: SENTENCE}));
        await expect(page.locator('#pr-email')).toHaveValue('');
        await page_open(page, urlmod('/auth/password-reset', {email: 'ann+work@corp.test'}));
        await expect(page.locator('#pr-email')).toHaveValue('ann+work@corp.test');
    });

    // The bar shows each view as drawn, and a theme is made by a click on it,
    // an edit and a reload (docs/themes.md).
    for (const [button, title] of [['Reset Sent', 'Check your email'], ['Verify Email', 'Verify your email'], ['Verify Success', 'Email verified!'], ['Reset Confirm', 'Set new password']]) {
        test(`the demo bar shows ${button} as drawn, after a reload too`, async function ({page}) {
            await page_open(page, '/auth/sign-in');
            await page.getByRole('button', {name: button, exact: true}).click();
            await expect(page.locator('h1:visible')).toHaveText(title);
            await page_reload(page);
            await expect(page.locator('h1:visible')).toHaveText(title);
            await expect(page.getByTestId('reset-link-dead')).toBeHidden();
        });
    }

});

// What a page tells stands in the tab it was done in: a phone reloads the
// tab of one who comes back from the mail app.
test.describe('a page of what was done', function () {

    test('a password reset asked: a reload, Back and Forward keep the notice and its address', async function ({page}) {
        await page_open(page, '/auth/password-reset');
        await page.locator('#pr-email').fill('ann@corp.test');
        await page.locator('#pr-submit').click();
        await expect(page.locator('#pr-sent-email')).toHaveText('ann@corp.test');
        await page_reload(page);
        await expect(page.locator('#pr-sent-email')).toHaveText('ann@corp.test');
        await page.goBack();
        await expect(page.locator('#pr-submit')).toBeVisible();
        await page.goForward();
        await expect(page.locator('#pr-sent-email')).toBeVisible();
        await expect(page.locator('#pr-sent-email')).toHaveText('ann@corp.test');
        await page.getByRole('link', {name: 'try again'}).click();
        await expect(page.locator('#pr-email')).toHaveValue('ann@corp.test');
    });

    test('a sign-in email asked: the notice and the code page name its address after a reload', async function ({page}) {
        const email = `told-${Date.now().toString(36)}@authwall.test`;
        await page_open(page, '/auth/magic-link?return=/some/page');
        await page.getByTestId('magic-request-email').fill(email);
        await page.getByTestId('magic-request-submit').click();
        await expect(page.locator('#ml-sent-email')).toHaveText(email);
        await page_reload(page);
        await expect(page.locator('#ml-sent-email')).toHaveText(email);
        await page.getByTestId('magic-notice-code').click();
        await expect(page.locator('#mc-email-display')).toHaveText(email);
        await page_reload(page);
        await expect(page.locator('#mc-email-display')).toHaveText(email);
        await page.goBack();
        await expect(page.locator('#ml-sent-email')).toBeVisible();
        await expect(page.locator('#ml-sent-email')).toHaveText(email);
        await page.getByTestId('magic-notice-retry').click();
        await expect(page.getByTestId('magic-request-email')).toHaveValue(email);
        await expect(page).toHaveURL('/auth/magic-link?return=%2Fsome%2Fpage');
    });

    test('an address confirmed by its link: a reload keeps it said, and Back finds the link spent', async function ({page}) {
        const {email, user_id} = await sign_up_with_primary(page, {primary: false});
        await using db = open_e2e_db();
        const link = await verify_link_insert(db, {email, user_id});
        await page_open(page, link);
        await page.getByTestId('link-submit').click();
        await expect(page.locator('h1:visible')).toHaveText('Email verified!');
        await page_reload(page);
        await expect(page.locator('h1:visible')).toHaveText('Email verified!');
        await page.goBack();
        await expect(page.getByTestId('link-error')).toHaveText('Invalid or expired verification link');
        await expect(page.getByTestId('link-submit')).toBeDisabled();
        await page.goForward();
        await page.getByRole('button', {name: 'Go to profile'}).click();
        await expect(page).toHaveURL('/auth/profile');
    });

    // The address is confirmed on the phone, and the notice left open on the
    // computer is loaded again.
    test('a verify notice goes on to the page asked for once the address is confirmed', async function ({page}) {
        const {email} = await sign_up_with_primary(page, {primary: false});
        await page_open(page, '/auth/email-verify/sent?return=/some/page');
        await expect(page.locator('h1:visible')).toHaveText('Check your email');
        await using db = open_e2e_db();
        await db('user_identities').where({type: 'email', value_normalized: email}).update({verified_at: new Date()});
        await page.reload();
        await page.waitForURL(v => v.pathname === '/some/page');
    });

});

test.describe('a page of a way in that is off', function () {

    const cases = [
        {name: 'no magic link', change: v => delete v.flows.magic_link, paths: ['/auth/magic-link', '/auth/magic-link/sent', '/auth/magic-link/confirm']},
        {name: 'a magic link with no code', change: v => v.flows.magic_link.mode = 'link', paths: ['/auth/magic-link/confirm']},
        {name: 'no password', change: v => delete v.flows.password, paths: ['/auth/password-reset', '/auth/password-reset/sent']},
        {name: 'no mailer', change: v => v.actions.can_change_email = false, paths: ['/auth/password-reset', '/auth/password-reset/sent']},
        {name: 'no mailer', change: v => v.actions.can_change_email = false, paths: ['/auth/email-verify', '/auth/email-verify/sent', '/auth/email-change/request'], signed_in: true},
    ];
    for (const {name, change, paths, signed_in} of cases) {
        test(`${name}: ${paths.join(', ')} open ${signed_in ? 'the profile' : 'sign-in'}`, async function ({page}) {
            if (signed_in) {
                await sign_up_with_primary(page, {primary: false});
            }
            await status_change(page, change);
            const opened = signed_in ? PROFILE : SIGN_IN;
            expect(await pages_open(page, paths)).toEqual(Object.fromEntries(paths.map(v => [v, opened])));
        });
    }

    // A route that is not there is a 404 to one signed in, and sign-in to
    // anyone else.
    for (const signed_in of [false, true]) {
        test(`a mailed link says it cannot be used here, ${signed_in ? 'signed in' : 'with nobody signed in'}`, async function ({page}) {
            if (signed_in) {
                await sign_up_with_primary(page);
            }
            await page.route(v => v.pathname.endsWith('/confirm/open'), async function (route) {
                await route.continue({url: route.request().url().replace('/confirm/open', '/turned-off')});
            });
            await page_open(page, '/auth/magic-link/confirm?token=abc');
            await expect(page.getByTestId('link-error')).toHaveText('This link cannot be used here');
            await expect(page.getByTestId('link-submit')).toBeDisabled();
            await page_open(page, '/auth/password-reset/confirm?token=abc');
            await expect(page.getByTestId('reset-link-error')).toHaveText('This link cannot be used here');
            await expect(page.locator('#rc-submit')).toBeHidden();
        });
    }

    test('a mailed link the server could not look up says to try again', async function ({page}) {
        await page.route(v => v.pathname.endsWith('/confirm/open'), v => v.fulfill({status: 503, contentType: 'application/json', body: '{"error":"An error occurred"}'}));
        await page_open(page, '/auth/magic-link/confirm?token=abc');
        await expect(page.getByTestId('link-error')).toHaveText('The link could not be checked: reload the page to try again');
    });

});

// Each address opened anew, as a link opens it: where the page then stands,
// and its title; null for a page of the app.
async function pages_open(page, paths)
{
    const out = {};
    for (const path of paths) {
        await page.goto('about:blank');
        await page.goto(path);
        await expect(page.locator('#preloader')).toHaveCount(0);
        const {pathname, search} = new URL(page.url());
        const title = pathname.startsWith('/auth/') ? await page.locator('h1:visible').textContent() : null;
        out[path] = {opens: `${pathname}${search}`, title};
    }
    return out;
}

async function page_open(page, path)
{
    await page.goto(path);
    await expect(page.locator('#preloader')).toHaveCount(0);
}

async function page_reload(page)
{
    await page.reload();
    await expect(page.locator('#preloader')).toHaveCount(0);
}

// The server's own answer, changed as a server set up another way would.
async function status_change(page, change)
{
    await page.route(v => v.pathname === '/auth/status', async function (route) {
        const response = await route.fetch();
        const json = await response.json();
        change(json);
        await route.fulfill({response, json});
    });
}

// The e2e mailer delivers nothing: the letter's link, with a token the test
// knows.
async function verify_link_insert(db, {email, user_id})
{
    const token = crypto.randomBytes(32).toString('hex');
    const token_hash = crypto.createHash('sha256').update(token).digest('base64url');
    const now = new Date();
    await db('email_verify_tokens').insert({user_id, email_normalized: email, token_hash, created_at: now, updated_at: now, expires_at: new Date(Date.now() + 30*60*1000)});
    return urlmod('/auth/email-verify/confirm', {token});
}

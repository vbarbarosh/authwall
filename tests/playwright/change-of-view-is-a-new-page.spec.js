const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// A change of view is a new page to whoever hears it or goes by the
// keyboard. The control pressed is hidden with its view, and the next Tab
// went on from its place in the file: to the footer, out of the page, and
// only then into the view (WCAG 2.4.3, AW-196). The tab, a bookmark and the
// history called every view "Authwall", and the titles of a page's parts
// were no headings (WCAG 2.4.2 and 1.3.1, AW-199).

const DAY = 24*60*60*1000;

// Where one is, what is pressed, the view it opens: its heading, its name in
// the tab, and the first control below the heading.
const CHANGES = [
    {from: '/auth/sign-in', press: {role: 'link', name: 'Create one'}, heading: 'Create an account', title: 'Create an account', next: {role: 'link', name: 'Sign up with Google'}},
    {from: '/auth/sign-up', press: {role: 'link', name: 'Sign in'}, heading: 'Welcome back', title: 'Sign in', next: {role: 'link', name: 'Continue with Google'}},
    {from: '/auth/sign-in', press: {role: 'link', name: 'Forgot password?'}, heading: 'Reset your password', title: 'Reset your password', next: {role: 'textbox', name: 'Email address'}},
    {from: '/auth/password-reset', press: {role: 'link', name: '← Back to sign in'}, heading: 'Welcome back', title: 'Sign in', next: {role: 'link', name: 'Continue with Google'}},
    {from: '/auth/magic-link/sent', press: {role: 'button', name: 'Send a new email'}, heading: 'Passwordless sign in', title: 'Passwordless sign in', next: {role: 'textbox', name: 'Email address'}},
    {from: '/auth/profile', press: {role: 'link', name: 'Sign out'}, heading: 'Sign out?', title: 'Sign out?', next: {role: 'button', name: 'Sign out'}},
    {from: '/auth/sessions', press: {role: 'link', name: '← Back to profile'}, heading: 'Your profile', title: 'Your profile', next: {role: 'button', name: 'Upload photo'}},
];

// Each view's name in the tab.
const TITLES = {
    'sign-in': 'Sign in',
    'sign-up': 'Create an account',
    'pw-reset-req': 'Reset your password',
    'pw-reset-sent': 'Check your email',
    'pw-reset-confirm': 'Set new password',
    'magic-req': 'Passwordless sign in',
    'magic-sent': 'Check your email',
    'magic-confirm': 'Enter your code',
    'confirm': 'Confirm it is you',
    'profile': 'Your profile',
    'sessions': 'Active sessions',
    'personal-access-tokens': 'Personal access tokens',
    'sign-out': 'Sign out?',
    'email-verify-req': 'Verify your email',
    'email-verify-sent': 'Check your email',
    'email-verify-success': 'Email verified!',
    'email-change-req': 'Change your email',
    'email-change-approve-sent': 'Approve at your current address',
    'email-change-sent': 'Check your email',
    'email-change-success': 'Email updated',
};

test.describe('a change of view is a new page', function () {

    for (const {from, press, heading, title, next} of CHANGES) {
        test(`${from}, "${press.name}": the focus is on "${heading}", the next Tab goes on below it`, async function ({page}) {
            if (['/auth/profile', '/auth/sessions'].includes(from)) {
                await sign_up_with_primary(page);
            }
            await page_reach(page, from);
            await view_shown(page).getByRole(press.role, {name: press.name, exact: true}).press('Enter');
            await heading_expect_focused(page, heading, title);

            await page.keyboard.press('Tab');
            await expect(view_shown(page).getByRole(next.role, {name: next.name, exact: true})).toBeFocused();
        });
    }

    test('Back and Forward are changes of view, and so is a form that takes another\'s place in one', async function ({page}) {
        await sign_up_with_primary(page, {primary: false});
        await status_serve(page, with_a_held_address);
        await page_open(page, '/auth/email-verify');
        await view_shown(page).getByRole('button', {name: 'Change it'}).press('Enter');
        await heading_expect_focused(page, 'Change your address', 'Change your address');
        await page.goBack();
        await heading_expect_focused(page, 'Verify your email', 'Verify your email');
        await page.goForward();
        await heading_expect_focused(page, 'Change your address', 'Change your address');

        await view_shown(page).getByRole('link', {name: '← Back to profile'}).press('Enter');
        await heading_expect_focused(page, 'Your profile', 'Your profile');
        await page.goBack();
        await heading_expect_focused(page, 'Change your address', 'Change your address');
    });

    // Asked for again, a view is no new page: the focus stays on what was
    // pressed.
    test('a view that shows itself again leaves the focus where it is', async function ({page}) {
        await sign_up_with_primary(page, {primary: false});
        await status_serve(page, with_a_resend_open);
        await page.route(v => v.pathname === '/auth/email-verify/request', v => v.fulfill({json: {final_url: '/auth/email-verify/sent'}}));
        await page_open(page, '/auth/email-verify/sent');
        const resend = page.getByRole('button', {name: 'request another email'});
        const posted = page.waitForResponse(v => new URL(v.url()).pathname === '/auth/email-verify/request');
        await resend.press('Enter');
        await posted;
        await page.waitForLoadState('networkidle');
        await expect(resend).toBeFocused();
        await expect(page).toHaveTitle('Check your email - Authwall');
    });

    // The status just read changes the heading of the verify page: for this
    // account it asks for a first address.
    test('a page as it opens has its name, and is read from its top', async function ({page}) {
        await page_open(page, '/auth/sign-in');
        await expect(page).toHaveTitle('Sign in - Authwall');
        expect(await page.evaluate(() => document.activeElement.tagName)).toBe('BODY');

        await sign_up_with_primary(page);
        await status_serve(page, without_an_address);
        await page_open(page, '/auth/email-verify');
        await expect(page).toHaveTitle('Add your email - Authwall');
        expect(await page.evaluate(() => document.activeElement.tagName)).toBe('BODY');
    });

    // The name stays in the browser's history: it holds the page's own words
    // alone, nothing of the link.
    for (const [path, title] of [['/auth/magic-link/confirm', 'Sign in'], ['/auth/email-verify/confirm', 'Confirm your email'], ['/auth/email-change/approve', 'Approve the move'], ['/auth/email-change/confirm', 'Confirm your new address']]) {
        test(`the page of a mailed link, ${path}, is named "${title}"`, async function ({page}) {
            await page_open(page, `${path}?token=mailed-secret-1&email=someone@authwall.test`);
            await expect(page).toHaveTitle(`${title} - Authwall`);
        });
    }

    test('each view has its name in the tab, and one h1 in the page\'s main part', async function ({page}) {
        await sign_up_with_primary(page);
        await page_open(page, '/auth/profile');
        expect(await page.evaluate(() => Array.from(document.querySelectorAll('[data-view]')).map(v => v.dataset.view).filter(v => v !== 'link'))).toEqual(Object.keys(TITLES));
        for (const [view, title] of Object.entries(TITLES)) {
            await page.evaluate(v => window.view_show(v, true, true), view);
            await expect(page).toHaveTitle(`${title} - Authwall`);
            await expect(page.getByRole('main').getByRole('heading', {level: 1})).toHaveCount(1);
        }
    });

    test('the parts of a page are headings under its own', async function ({page}) {
        await sign_up_with_primary(page);
        await status_serve(page, with_tokens);
        for (const [path, parts] of [['/auth/profile', ['Connected identities', 'Change password', 'Danger zone']], ['/auth/sessions', ['Current session', 'Other sessions']], ['/auth/personal-access-tokens', ['Active tokens', 'Expired', 'Create token']]]) {
            await page_open(page, path);
            await expect(page.getByRole('main').getByRole('heading', {level: 2})).toHaveText(parts);
        }
    });

});

function view_shown(page)
{
    return page.locator('[data-view].active');
}

// The view shown has the heading, the focus is on it, and the tab has its name.
async function heading_expect_focused(page, heading, title)
{
    await expect(view_shown(page).getByRole('heading', {name: heading, level: 1})).toBeFocused();
    await expect(page).toHaveTitle(`${title} - Authwall`);
}

// Comes to a page as a person does: to the notice of a letter by asking for
// one, to the others by their address.
async function page_reach(page, path)
{
    if (path !== '/auth/magic-link/sent') {
        await page_open(page, path);
        return;
    }
    await page_open(page, '/auth/magic-link');
    await view_shown(page).getByRole('textbox', {name: 'Email address'}).fill('someone@authwall.test');
    await page.keyboard.press('Enter');
    await expect(view_shown(page).getByRole('heading', {name: 'Check your email'})).toBeVisible();
}

// Opens a page and waits for it to be drawn: the preloader faded and gone.
async function page_open(page, path)
{
    await page.goto(path);
    await expect(page.locator('#preloader')).toHaveCount(0);
}

// Answers each status the page reads with the one of now, changed.
async function status_serve(page, change)
{
    const response = await page.request.get('/auth/status');
    const status = change(await response.json());
    await page.route(v => v.pathname === '/auth/status', v => v.fulfill({json: status}));
}

// An account whose address waits for its letter: the verify page names the
// address and offers to change it.
function with_a_held_address(status)
{
    return {...status, held_email: 'someone@authwall.test'};
}

// An account with a username alone.
function without_an_address(status)
{
    return {...status, providers: status.providers.filter(v => v.type !== 'email')};
}

// A letter is on its way, and another is free to be asked for.
function with_a_resend_open(status)
{
    const expires_at = new Date(Date.now() + 30000).toISOString();
    const resend_available_at = new Date(Date.now() - 1000).toISOString();
    return {...status, confirm_email: {expires_at, resend_available_at}};
}

// Access tokens are allowed: one works, and one expired.
function with_tokens(status)
{
    const token = {last_used_ip: null, last_used_at: null, token_prefix: 'awp_7Hk2Qm9x'};
    const personal_access_tokens = [
        {...token, uid: 't1', label: 'My laptop', expires_at: new Date(Date.now() + 90*DAY).toISOString()},
        {...token, uid: 't2', label: 'Old laptop', expires_at: new Date(Date.now() - 3*DAY).toISOString()},
    ];
    return {...status, actions: {...status.actions, can_manage_personal_access_tokens: true}, personal_access_tokens};
}

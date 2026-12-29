const sign_up_with_primary = require('./sign_up_with_primary');
const view_draw = require('./view_draw');
const {test, expect} = require('@playwright/test');

// Every action a pointer takes, the keyboard takes too (L-07): Tab reaches
// each control of a view, Enter in a field sends its form, once, and a form
// sent with no script posts, so nothing typed lands in an address. "Sign
// out", "Forgot password?", "Resend" and every "Back" were spans Tab passed
// over, "Upload photo" a label around a hidden field, and Enter in a field
// sent nothing but the sign-in.

// The views of a visitor and of a signed-in account, as each is opened, and
// those that say something was done, drawn.
const PATHS_SIGNED_OUT = ['/auth/sign-in', '/auth/sign-up', '/auth/password-reset', '/auth/password-reset/confirm?token=t', '/auth/password-reset/confirm?token=works', '/auth/magic-link', '/auth/magic-link/confirm', '/auth/email-verify/confirm?token=t'];
const PATHS_SIGNED_IN = ['/auth/profile', '/auth/sessions', '/auth/personal-access-tokens', '/auth/sign-out', '/auth/confirm', '/auth/email-change/request'];
const PATHS_OF_WHAT_WAS_DONE = ['/auth/password-reset/sent', '/auth/magic-link/sent', '/auth/email-verify/sent', '/auth/email-verify/success', '/auth/email-change/approve/sent', '/auth/email-change/sent', '/auth/email-change/success'];

// Each form of the page: where it is, what is typed, the field Enter is
// pressed in, and where its post goes. `account` is the one it needs: none,
// one with a confirmed address, one with an address to confirm, or one with
// a username alone. With no script the code boxes the script draws are not
// there: `plain` is the field that stands in their place.
const FORMS = [
    {name: 'sign-up', path: '/auth/sign-up', account: null, fields: {'#su-email': 'enter@authwall.test', '#su-user': 'enter', '#su-pass': 'pass1234', '#su-pass2': 'pass1234'}, enter: '#su-pass2', post: '/auth/sign-up'},
    {name: 'forgot password', path: '/auth/password-reset', account: null, fields: {'#pr-email': 'someone@authwall.test'}, enter: '#pr-email', post: '/auth/password-reset/request'},
    {name: 'new password', path: '/auth/password-reset/confirm?token=works', account: null, fields: {'#rc-pass': 'pass5678', '#rc-pass2': 'pass5678'}, enter: '#rc-pass2', post: '/auth/password-reset/confirm'},
    {name: 'magic link', path: '/auth/magic-link', account: null, fields: {'#ml-email': 'someone@authwall.test'}, enter: '#ml-email', post: '/auth/magic-link/request'},
    {name: 'magic code', path: '/auth/magic-link/confirm', account: null, code: '[data-view="magic-confirm"] .otp-input', post: '/auth/magic-link/confirm'},
    {name: 'confirm by code', path: '/auth/confirm', account: 'code', code: '#cf-code .otp-input', post: '/auth/confirm'},
    {name: 'confirm by password', path: '/auth/confirm', account: 'primary', fields: {'#cf-password': 'pass1234'}, enter: '#cf-password', post: '/auth/confirm'},
    {name: 'display name', path: '/auth/profile', account: 'primary', fields: {'#p-name': 'Ada Lovelace'}, enter: '#p-name', post: '/auth/profile'},
    {name: 'change password', path: '/auth/profile', account: 'primary', fields: {'#p-curpass': 'pass1234', '#p-newpass': 'pass5678', '#p-newpass2': 'pass5678'}, enter: '#p-newpass2', post: '/auth/change-password'},
    {name: 'delete account', path: '/auth/profile', account: 'primary', fields: {'#p-remove-confirm': 'DELETE'}, enter: '#p-remove-confirm', post: '/auth/account/remove'},
    {name: 'add email', path: '/auth/profile', account: 'username', fields: {'#p-add-email-input': 'added@authwall.test'}, enter: '#p-add-email-input', post: '/auth/email/add'},
    {name: 'tokens', path: '/auth/personal-access-tokens', account: 'tokens', fields: {'#pat-label': 'My laptop'}, enter: '#pat-label', post: '/auth/personal-access-tokens'},
    {name: 'verify, add an address', path: '/auth/email-verify', account: 'username', fields: {'#ev-add-email': 'added@authwall.test'}, enter: '#ev-add-email', post: '/auth/email/add'},
    {name: 'verify code', path: '/auth/email-verify/sent', account: 'unconfirmed', code: '#ev-code-otp .otp-input', plain: '#ev-code', post: '/auth/email-verify/confirm'},
    {name: 'email change', path: '/auth/email-change/request', account: 'primary', fields: {'#ecr-email': 'moved@authwall.test'}, enter: '#ecr-email', post: '/auth/email-change/request'},
];

test.describe('the keyboard reaches every action', function () {

    for (const path of PATHS_SIGNED_OUT) {
        test(`Tab reaches every control of ${path}`, async function ({page}) {
            await page_open(page, path);
            expect(await controls_unreached_find(page)).toEqual([]);
        });
    }

    for (const path of PATHS_SIGNED_IN) {
        test(`Tab reaches every control of ${path}, signed in`, async function ({page}) {
            await sign_up_with_primary(page);
            await page.route(v => v.pathname === '/auth/status', status_with_a_token);
            await page_open(page, path);
            expect(await controls_unreached_find(page)).toEqual([]);
        });
    }

    test('Tab reaches every control of /auth/email-verify, signed in with an address to confirm', async function ({page}) {
        await sign_up_with_primary(page, {primary: false});
        await page_open(page, '/auth/email-verify');
        await expect(page.getByRole('heading', {name: 'Verify your email'})).toBeVisible();
        expect(await controls_unreached_find(page)).toEqual([]);
    });

    for (const path of PATHS_OF_WHAT_WAS_DONE) {
        test(`Tab reaches every control of ${path}, drawn`, async function ({page}) {
            await page_open(page, '/auth/sign-in');
            await view_draw(page, path);
            await expect(page).toHaveURL(path);
            await page.evaluate(focus_move_to_top);
            expect(await controls_unreached_find(page)).toEqual([]);
        });
    }

    // Read over the whole page, the views not shown too: a click handler
    // stands on a control alone, and every form posts to a path of its own.
    test('no element but a control acts on a click, and every form posts', async function ({page}) {
        await page_open(page, '/auth/sign-in');
        expect(await page.evaluate(page_controls_check)).toEqual({clicks_on_other: [], forms_not_posted: []});
    });

    test('I Tab to Upload photo and press Enter: the file chooser opens', async function ({page}) {
        await sign_up_with_primary(page);

        // Listened for before the page opens: Playwright takes the place of
        // the browser's own chooser a moment after it is asked, and an Enter
        // pressed within it opens that one, which tells the test nothing.
        const chooser = page.waitForEvent('filechooser');
        await page_open(page, '/auth/profile');
        await focus_tab_to(page, page.getByRole('button', {name: 'Upload photo'}));
        await page.keyboard.press('Enter');
        expect((await chooser).isMultiple()).toBe(false);
    });

    // The link stays put while the countdown beside it runs: drawn again
    // every second, it took the focus away from under the keyboard.
    test('Tab reaches "request another email", and the focus stays on it', async function ({page}) {
        await sign_up_with_primary(page, {primary: false});
        await page.route(v => v.pathname === '/auth/status', status_with_a_resend_open);
        await page_open(page, '/auth/email-verify/sent');
        const resend = page.getByRole('button', {name: 'request another email'});
        await focus_tab_to(page, resend);
        const expires = page.locator('#ev-expires-copy');
        const shown = await expires.textContent();
        await expect(expires).not.toHaveText(shown);
        await expect(resend).toBeFocused();
    });

    test('Tab reaches every control of /auth/confirm, a code mailed', async function ({page}) {
        await account_open(page, 'code');
        await page_open(page, '/auth/confirm');
        await expect(page.getByRole('button', {name: 'Send a new code'})).toBeVisible();
        expect(await controls_unreached_find(page)).toEqual([]);
    });

    for (const path of ['/auth/profile', '/auth/sessions', '/auth/personal-access-tokens']) {
        test(`I Tab to Sign out on ${path} and press Enter: I am signed out`, async function ({page}) {
            await sign_up_with_primary(page);
            await page_open(page, path);
            await focus_tab_to(page, page.getByRole('link', {name: 'Sign out'}));
            await page.keyboard.press('Enter');
            await expect(page.getByTestId('signout-view')).toBeVisible();

            await focus_tab_to(page, page.getByTestId('signout-submit'));
            await page.keyboard.press('Enter');
            await expect.poll(() => status_read(page).then(v => v.authenticated)).toBe(false);
        });
    }

    // "Forgot password?" stands inside the sign-in form: pressing it opens
    // the reset form and sends nothing, even with a name and password typed.
    test('I Tab to Forgot password? and press Enter: the reset opens, the sign-in is not sent; Enter there sends the reset', async function ({page}) {
        const posts = posts_record(page);
        await page_open(page, '/auth/sign-in');
        await page.getByTestId('signin-password').fill('foo');
        await page.getByTestId('signin-username').fill('foo');
        const forgot = page.getByRole('link', {name: 'Forgot password?'});
        await focus_tab_to(page, forgot);
        await page.keyboard.press('Space');
        await page.keyboard.press('Enter');
        await expect(page.getByRole('heading', {name: 'Reset your password'})).toBeVisible();
        expect(posts).toEqual([]);

        await page.locator('#pr-email').fill('someone@authwall.test');
        await page.locator('#pr-email').press('Enter');
        await expect(page.getByRole('heading', {name: 'Check your email'})).toBeVisible();
        expect(posts).toEqual(['/auth/password-reset/request']);
    });

    for (const form of FORMS) {
        // The second Enter comes while the first post is on its way: the
        // button is busy, and nothing more is sent.
        test(`Enter in a field sends the form once: ${form.name}`, async function ({page}) {
            await account_open(page, form.account);
            await page_open(page, form.path);
            const field = await form_fill(page, form);
            const held = await posts_hold(page, form.post);

            await field.press('Enter');
            await expect.poll(() => held.count, {message: `Enter in ${form.enter ?? form.code} posts to ${form.post}`}).toBe(1);
            await field.press('Enter');
            const answered = page.waitForResponse(v => (new URL(v.url()).pathname === form.post) && (v.request().method() === 'POST'));
            held.release();
            await answered;
            expect(held.count).toBe(1);

            // The tokens page reads its status once more: a test gone before
            // its own answer to that failed the whole run, outside any test.
            await page.unrouteAll({behavior: 'wait'});
        });
    }

});

test.describe('a form sent with no script', function () {

    // The page with its script taken out, as a browser that failed to run
    // it would have it: every form, each field typed and Enter pressed.
    for (const form of FORMS) {
        test(`posts, and nothing typed is in the address: ${form.name}`, async function ({page}) {
            await account_open(page, form.account);
            await page.route(v => v.pathname === new URL(form.path, 'http://x').pathname, page_without_script);
            await page.goto(form.path);
            const field = page.locator(form.enter || form.plain || form.code).first();
            expect(await field.evaluate(form_of_field_show)).toEqual({method: 'post', action: form.post});

            await field.fill('typed-secret-1');
            const sent = page.waitForRequest(v => v.isNavigationRequest() && (v.frame() === page.mainFrame()));
            await field.press('Enter');
            const request = await sent;
            expect(request.method()).toBe('POST');
            expect(new URL(request.url()).pathname).toBe(form.post);
            expect(request.url()).not.toContain('typed-secret');
        });
    }

    // What the person sees then: Authwall refuses a post with no token, and
    // the sign-in page says so; the address holds nothing typed.
    test('a reset asked with no script lands on sign-in, which names the refusal', async function ({page}) {
        await page.route(v => v.pathname === '/auth/password-reset', page_without_script);
        await page.goto('/auth/password-reset');
        const field = page.locator('#pr-email');
        await field.evaluate(form_of_field_show);
        await field.fill('typed-secret-1@authwall.test');
        await field.press('Enter');
        await expect(page.getByTestId('signin-error')).toHaveText('Invalid CSRF Token');
        expect(page.url()).not.toContain('typed-secret');
    });

});

// Opens a page and waits for it to be drawn: the preloader faded and gone.
// A reset link whose token is "works" is answered as one that does, so its
// page draws the form; any other is dead, and its page says so.
async function page_open(page, path)
{
    await page.route(v => (v.pathname === '/auth/password-reset/confirm/open') && (v.searchParams.get('token') === 'works'), v => v.fulfill({json: {error: null, email: null}}));
    await page.goto(path);
    await expect(page.locator('#preloader')).toHaveCount(0);
}

// Signs in to the account a form needs.
async function account_open(page, account)
{
    if (account === 'primary') {
        await sign_up_with_primary(page);
    }
    else if (account === 'unconfirmed') {
        await sign_up_with_primary(page, {primary: false});
    }
    else if (account === 'tokens') {
        await sign_up_with_primary(page);
        await page.route(v => v.pathname === '/auth/status', status_with_a_token);
    }
    else if (account === 'username') {
        const username = `kb${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const status = await status_read(page);
        await page.request.post('/auth/sign-up', {form: {username, password: 'pass1234', password_confirm: 'pass1234', _csrf: status.csrf_token}});
    }
    else if (account === 'code') {
        await sign_up_with_primary(page, {is_code_mailed: true});
    }
}

// Types a form's fields, or its code into its boxes, and returns the field
// Enter is pressed in.
async function form_fill(page, form)
{
    if (form.code) {
        const boxes = page.locator(form.code);
        await expect(boxes.first()).toBeVisible();
        const count = await boxes.count();
        for (let i = 0; i < count; i++) {
            await boxes.nth(i).fill(String((i + 1) % 10));
        }
        return boxes.last();
    }
    for (const [selector, value] of Object.entries(form.fields)) {
        await page.locator(selector).fill(value);
    }
    return page.locator(form.enter);
}

// Holds the posts to `path` until release(), and counts them.
async function posts_hold(page, path)
{
    let release = null;

    const gate = new Promise(function (resolve) {
        release = resolve;
    });
    const out = {count: 0, release};
    await page.route(v => v.pathname === path, async function (route) {
        if (route.request().method() !== 'POST') {
            await route.fallback();
            return;
        }
        out.count += 1;
        await gate;
        await route.fallback();
    });
    return out;
}

// The paths the page posts to, as it posts.
function posts_record(page)
{
    const out = [];
    page.on('request', function (request) {
        if (request.method() === 'POST') {
            out.push(new URL(request.url()).pathname);
        }
    });
    return out;
}

async function status_read(page)
{
    const response = await page.request.get('/auth/status');
    return response.json();
}

// Presses Tab until `locator` has the focus; fails when a whole round of
// the page's stops never reaches it.
async function focus_tab_to(page, locator)
{
    await expect(locator).toHaveCount(1);
    const stops = await page.evaluate(tab_stops_count);
    for (let i = 0; i < stops; i++) {
        await page.keyboard.press('Tab');
        if (await locator.evaluate(v => v === document.activeElement)) {
            return;
        }
    }
    throw new Error(`Tab never reached ${locator}: ${stops} stops tried`);
}

// Presses Tab through a whole round of the page's stops and names the
// controls of the view shown that the focus never reached.
async function controls_unreached_find(page)
{
    const controls = await page.evaluate(view_controls_number);
    const stops = await page.evaluate(tab_stops_count);
    const reached = new Set();
    for (let i = 0; i < stops; i++) {
        await page.keyboard.press('Tab');
        reached.add(await page.evaluate(focus_probe_read));
    }
    return controls.filter(v => !reached.has(v.n)).map(v => v.text);
}

// In the page: the controls of the view shown that a pointer works, each
// numbered. A control is an element under a hand cursor, its outermost,
// or a field; a disabled button has no hand.
function view_controls_number()
{
    const view = document.querySelector('[data-view].active');
    const out = [];
    for (const el of view.querySelectorAll('*')) {
        if (!el.checkVisibility() || (getComputedStyle(el).visibility !== 'visible')) {
            continue;
        }
        const is_hand = getComputedStyle(el).cursor === 'pointer';
        const is_inside_hand = getComputedStyle(el.parentElement).cursor === 'pointer';
        const is_field = el.matches('input:not([type=hidden]), select, textarea');
        if ((is_hand && !is_inside_hand) || is_field) {
            el.dataset.tabProbe = String(out.length);
            out.push({n: el.dataset.tabProbe, text: `${el.tagName.toLowerCase()} "${el.textContent.trim() || el.id}"`});
        }
    }
    return out;
}

// In the page: the elements that open a view or do something, by the
// attribute the page's click listener reads, that are no control, and the
// forms the browser would not post, by what they hold.
function page_controls_check()
{
    const clicks_on_other = Array.from(document.querySelectorAll('[data-show-view], [data-action]')).filter(v => !v.matches('a[href], button')).map(v => v.outerHTML);
    const forms_not_posted = Array.from(document.forms).filter(v => (v.getAttribute('method') !== 'post') || !v.getAttribute('action')).map(v => v.id);
    return {clicks_on_other, forms_not_posted};
}

// In the page: the next Tab starts at its top, as on a page just opened. A
// view drawn has the focus on its heading, and Firefox, once round, comes
// back to the last field that had it, not to the first link.
function focus_move_to_top()
{
    const top = document.createElement('span');
    top.tabIndex = -1;
    document.body.prepend(top);
    top.focus();
}

// In the page: the number of the control that has the focus, or of the one
// around it.
function focus_probe_read()
{
    const probe = document.activeElement?.closest('[data-tab-probe]');
    return probe ? probe.dataset.tabProbe : null;
}

// In the page: enough presses of Tab to go once round every stop, from
// wherever the focus starts, past the browser's own stop and back.
function tab_stops_count()
{
    const stops = Array.from(document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')).filter(v => v.checkVisibility());
    return stops.length + 3;
}

// In the page: shows the form a field stands in, its view and every box
// around it, and tells how the browser would send it.
function form_of_field_show(field)
{
    for (let el = field; el; el = el.parentElement) {
        el.hidden = false;
        if (el.dataset.view) {
            el.classList.add('active');
        }
        if (getComputedStyle(el).display === 'none') {
            el.style.display = 'block';
        }
    }
    if (!field.form) {
        return null;
    }
    return {method: field.form.getAttribute('method'), action: field.form.getAttribute('action')};
}

// The page as a browser that failed to run its script has it: no script,
// and drawn, no longer behind the preloader.
async function page_without_script(route)
{
    if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
    }
    const response = await route.fetch();
    const html = await response.text();
    const body = html.replace(/<script\b[\s\S]*<\/script>/, '').replace('<body data-demo="0" class="loading">', '<body data-demo="0">');
    await route.fulfill({response, body});
}

// The status with personal access tokens turned on, and one token.
async function status_with_a_token(route)
{
    const response = await route.fetch();
    const status = await response.json();
    status.actions.can_manage_personal_access_tokens = true;
    status.personal_access_tokens = [{uid: 'pat1', label: 'My laptop', token_prefix: 'awp_7Hk2Qm9x', last_used_ip: null, last_used_at: null, expires_at: new Date(Date.now() + 3*86400000).toISOString()}];
    await route.fulfill({response, json: status});
}

// The status of a verification mailed a while ago, its code good for 30
// seconds more: another may be asked now.
async function status_with_a_resend_open(route)
{
    const response = await route.fetch();
    const status = await response.json();
    status.confirm_email = {expires_at: new Date(Date.now() + 30000).toISOString(), resend_available_at: new Date(Date.now() - 1000).toISOString()};
    await route.fulfill({response, json: status});
}

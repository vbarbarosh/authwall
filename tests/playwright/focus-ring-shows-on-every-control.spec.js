const sign_up_with_primary = require('./sign_up_with_primary');
const view_draw = require('./view_draw');
const {test, expect} = require('@playwright/test');

const DOCS = 'http://127.0.0.1:3100';

// Whoever follows the focus by eye sees it on every control (AW-195): the
// pixels around a control with the focus differ by 3 to 1 or more from the
// same pixels without it, all round it, on the white card and on the grey
// rows, and in forced colours too. A button's focus was a 3 px halo of
// indigo at 18 %, 1.32 to 1 against the card: not one pixel changed by 3
// to 1, on any kind of button or on the provider links.

// Each kind of control, on the page it stands on. Found by its words, not
// its role: a control that was a span has none.
const SIGN_IN_CONTROLS = [
    {kind: 'primary button', find: v => v.getByTestId('signin-submit')},
    {kind: 'outline button', find: v => v.getByText('Send me a magic link')},
    {kind: 'provider link, white', find: v => v.getByTestId('signin-google')},
    {kind: 'provider link, dark', find: v => v.getByTestId('signin-github')},
    {kind: 'provider link, coloured', find: v => v.getByTestId('signin-discord')},
    {kind: 'link beside a label', find: v => v.getByText('Forgot password?', {exact: true})},
    {kind: 'link in the grey footer', find: v => v.getByText('Create one', {exact: true})},
    {kind: 'brand link', find: v => v.locator('[data-view].active a.brand')},
    {kind: 'version link, on the page', find: v => v.getByTestId('version-link')},
    {kind: 'text field', find: v => v.getByTestId('signin-username')},
];

const PROFILE_CONTROLS = [
    {kind: 'small outline button, on the grey photo block', find: v => v.getByText('Upload photo', {exact: true})},
    {kind: 'ghost button', find: v => v.getByText('View sessions →', {exact: true})},
    {kind: 'ghost button, on a grey row', find: v => v.getByTestId('email-change-open')},
    {kind: 'danger button', find: v => v.getByTestId('profile-remove-account')},
    {kind: 'link in the grey footer, Sign out', find: v => v.locator('[data-view].active .card-footer').getByText('Sign out', {exact: true})},
];

test.describe('the focus shows on every control', function () {

    test('on sign-in', async function ({page}) {
        await page_open(page, '/auth/sign-in');
        expect(await focus_rings_find_faint(page, SIGN_IN_CONTROLS)).toEqual([]);
    });

    test('on the magic link notice, and the verify notice', async function ({page}) {
        await page_open(page, '/auth/sign-in');
        await view_draw(page, '/auth/magic-link/sent');
        expect(await focus_rings_find_faint(page, [{kind: 'ghost button', find: v => v.getByTestId('magic-notice-retry')}])).toEqual([]);
        await view_draw(page, '/auth/email-verify/sent');
        expect(await focus_rings_find_faint(page, [{kind: 'link in a blue notice', find: v => v.getByText('request another email', {exact: true})}])).toEqual([]);
    });

    test('on the profile', async function ({page}) {
        await sign_up_with_primary(page);
        await page_open(page, '/auth/profile');
        expect(await focus_rings_find_faint(page, PROFILE_CONTROLS)).toEqual([]);
    });

    test('on confirm', async function ({page}) {
        await sign_up_with_primary(page, {is_code_mailed: true});
        await page_open(page, '/auth/confirm');
        const controls = [
            {kind: 'code box', find: v => v.locator('#cf-code .otp-input').first()},
            {kind: 'text button', find: v => v.getByTestId('confirm-send')},
        ];
        expect(await focus_rings_find_faint(page, controls)).toEqual([]);
    });

    // Another session is listed with its Revoke on a grey row.
    test('on sessions', async function ({page, request}) {
        const {username} = await sign_up_with_primary(page);
        const status = await (await request.get('/auth/status')).json();
        await request.post('/auth/sign-in', {form: {username, password: 'pass1234', _csrf: status.csrf_token}});
        await page_open(page, '/auth/sessions');
        const controls = [
            {kind: 'ghost button, red, on a grey row', find: v => v.locator('#sessions-others').getByText('Revoke', {exact: true})},
            {kind: 'danger button', find: v => v.getByText('Revoke all other sessions', {exact: true})},
        ];
        expect(await focus_rings_find_faint(page, controls)).toEqual([]);
    });

    // The token just made stands in a green box with its copy buttons. It
    // is made by the keyboard: after a click, Firefox and WebKit no longer
    // show the focus a script gives.
    test('on tokens', async function ({page}) {
        await sign_up_with_primary(page);
        await page.route(v => v.pathname === '/auth/status', status_with_tokens_on);
        await page.route(v => v.pathname === '/auth/personal-access-tokens', token_made);
        await page_open(page, '/auth/personal-access-tokens');
        await page.locator('#pat-label').fill('My laptop');
        await page.locator('#pat-label').press('Enter');
        await expect(page.locator('#pat-created')).toBeVisible();
        await page.waitForFunction(token_box_scrolled_check);
        const controls = [
            {kind: 'select', find: v => v.locator('#pat-expires')},
            {kind: 'outline button', find: v => v.getByRole('button', {name: 'Create token'})},
            {kind: 'ghost button, on the green box', find: v => v.getByRole('button', {name: 'Copy token'})},
        ];
        expect(await focus_rings_find_faint(page, controls)).toEqual([]);
    });

    // Windows' contrast themes draw every colour from the system's own few:
    // a ring made of a shadow is gone, an outline takes the system's colour.
    test('in forced colours', async function ({page, browserName}) {
        test.skip(browserName !== 'chromium', 'only Chromium emulates forced colours');
        await page.emulateMedia({forcedColors: 'active'});
        await page_open(page, '/auth/sign-in');
        const controls = [
            {kind: 'primary button', find: v => v.getByTestId('signin-submit')},
            {kind: 'provider link', find: v => v.getByTestId('signin-github')},
            {kind: 'link beside a label', find: v => v.getByText('Forgot password?', {exact: true})},
            {kind: 'text field', find: v => v.getByTestId('signin-username')},
        ];
        expect(await focus_rings_find_faint(page, controls)).toEqual([]);
    });

    // The documentation's search field showed its focus by its border
    // alone, which forced colours keep one colour.
    test('on the documentation\'s search field, in forced colours', async function ({page, browserName}) {
        test.skip(browserName !== 'chromium', 'only Chromium emulates forced colours');
        await page.emulateMedia({forcedColors: 'active'});
        await page.goto(`${DOCS}/config.html`);
        expect(await focus_rings_find_faint(page, [{kind: 'search field', find: v => v.locator('.search-input').first()}])).toEqual([]);
    });

});

// Opens a page and waits for it to be drawn: the preloader faded and gone.
async function page_open(page, path)
{
    await page.goto(path);
    await expect(page.locator('#preloader')).toHaveCount(0);
}

// The controls whose focus does not show: each pictured without the focus
// and with it, as one who follows the focus by eye sees it. The focus
// shows when the pixels it changes by 3 to 1 or more go all round the
// control: across every column of it, above and below its middle, and
// across every row, left and right of it; its corners aside.
async function focus_rings_find_faint(page, controls)
{
    const scratch = await page.context().newPage();
    const out = [];
    for (const control of controls) {
        const measured = await focus_ring_measure(page, scratch, control.find(page));
        const sides = Object.values(measured.sides);
        if (!measured.is_focused || sides.some(v => v < 1)) {
            out.push({kind: control.kind, ...measured});
        }
    }
    await scratch.close();
    return out;
}

async function focus_ring_measure(page, scratch, control)
{
    // In the middle of the window: a control scrolled only into view can
    // sit at its edge, its ring above or below it off the screen.
    await control.evaluate(v => v.scrollIntoView({block: 'center', inline: 'center'}));
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.activeElement?.blur());
    const box = await control.boundingBox();
    const viewport = page.viewportSize();
    const x = Math.max(0, Math.floor(box.x) - 8);
    const y = Math.max(0, Math.floor(box.y) - 8);
    const clip = {x, y, width: Math.min(viewport.width - x, Math.ceil(box.width) + 16), height: Math.min(viewport.height - y, Math.ceil(box.height) + 16)};
    const before = await page.screenshot({clip, animations: 'disabled'});

    // A key pressed first: the focus that follows is a keyboard's, which
    // the browser shows.
    await page.keyboard.press('Shift');
    await control.focus();
    const is_focused = await control.evaluate(v => (v === document.activeElement) && v.matches(':focus-visible'));
    const after = await page.screenshot({clip, animations: 'disabled'});
    const radius = await control.evaluate(v => parseFloat(getComputedStyle(v).borderTopLeftRadius) || 0);
    const inside = {left: box.x - x, top: box.y - y, right: box.x + box.width - x, bottom: box.y + box.height - y, width: clip.width, radius};
    const sides = await scratch.evaluate(focus_sides_measure, [before.toString('base64'), after.toString('base64'), inside]);
    return {is_focused, sides};
}

// In a blank page: of two pictures of one control, how far round it the
// pixels changed by 3 to 1 or more go, by WCAG's luminance: the share of
// its columns with such a pixel above its middle, and below; of its rows,
// to the left, and to the right. The corners are left out: as far as
// they are rounded, and a tenth of each side at the least.
async function focus_sides_measure([before, after, inside])
{
    async function pixels_read(base64) {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        return {data: context.getImageData(0, 0, image.width, image.height).data, width: image.width, height: image.height};
    }
    function channel_linear(value) {
        const c = value/255;
        return (c <= 0.03928) ? c/12.92 : ((c + 0.055)/1.055)**2.4;
    }
    function luminance(data, i) {
        return 0.2126*channel_linear(data[i]) + 0.7152*channel_linear(data[i + 1]) + 0.0722*channel_linear(data[i + 2]);
    }
    const a = await pixels_read(before);
    const b = await pixels_read(after);
    const scale = a.width/inside.width;
    function is_changed(px, py) {
        const i = 4*(py*a.width + px);
        const la = luminance(a.data, i);
        const lb = luminance(b.data, i);
        return (Math.max(la, lb) + 0.05)/(Math.min(la, lb) + 0.05) >= 3;
    }
    const left = Math.round(inside.left*scale);
    const right = Math.min(a.width, Math.round(inside.right*scale));
    const top = Math.round(inside.top*scale);
    const bottom = Math.min(a.height, Math.round(inside.bottom*scale));
    const middle_x = (left + right)/2;
    const middle_y = (top + bottom)/2;
    const counts = {top: 0, bottom: 0, left: 0, right: 0};
    const corner_x = Math.max((right - left)/10, inside.radius*scale);
    const corner_y = Math.max((bottom - top)/10, inside.radius*scale);
    const columns = [];
    for (let px = Math.ceil(left + corner_x); px < right - corner_x; px++) {
        columns.push(px);
    }
    const rows = [];
    for (let py = Math.ceil(top + corner_y); py < bottom - corner_y; py++) {
        rows.push(py);
    }
    for (const column of columns) {
        const changed = [];
        for (let py = 0; py < a.height; py++) {
            if (is_changed(column, py)) {
                changed.push(py);
            }
        }
        counts.top += changed.some(v => v < middle_y) ? 1 : 0;
        counts.bottom += changed.some(v => v > middle_y) ? 1 : 0;
    }
    for (const row of rows) {
        const changed = [];
        for (let px = 0; px < a.width; px++) {
            if (is_changed(px, row)) {
                changed.push(px);
            }
        }
        counts.left += changed.some(v => v < middle_x) ? 1 : 0;
        counts.right += changed.some(v => v > middle_x) ? 1 : 0;
    }
    return {top: Math.round(100*counts.top/columns.length)/100, bottom: Math.round(100*counts.bottom/columns.length)/100, left: Math.round(100*counts.left/rows.length)/100, right: Math.round(100*counts.right/rows.length)/100};
}

// In the page: true once the page's smooth scroll to the token just made
// has ended, the box at the top of the window or the page at its end. Still
// on its way, it moves a control between its two pictures.
function token_box_scrolled_check()
{
    const top = document.getElementById('pat-created').getBoundingClientRect().top;
    const is_at_end = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
    return (Math.abs(top) < 1) || is_at_end;
}

// The status with personal access tokens turned on.
async function status_with_tokens_on(route)
{
    const response = await route.fetch();
    const status = await response.json();
    status.actions.can_manage_personal_access_tokens = true;
    status.personal_access_tokens = [];
    await route.fulfill({response, json: status});
}

// A token made: the answer the page shows once.
async function token_made(route)
{
    if (route.request().method() !== 'POST') {
        await route.fallback();
        return;
    }
    await route.fulfill({json: {token: 'awp_7Hk2Qm9xExampleTokenShownOnce0123456789'}});
}

const sign_up_with_primary = require('./sign_up_with_primary');
const view_draw = require('./view_draw');
const {test, expect} = require('@playwright/test');

// One who listens to the page is told what it shows (AW-60): an error the
// moment it appears and the field it is about, a save done, the name of
// each code box and of the photo picker. None of the page's error and
// notice blocks had a role, no field said it was in error, and 18 code
// boxes had no name. The light grey text read 2.60 to 1 on white, and a
// token's "expires in 3 days" 2.97 to 1 on its grey row.

// An error as long as a refusal gets: a sentence, and one long address.
const ERROR_SENTENCE = 'This sign-in was refused because the account it would use is held by another person who signed up with the same address in another browser, and nothing was changed: sign in with your password, or ask for a new link, and if this keeps happening write to the people who run this site with the time it happened';
const ERROR_ADDRESS = 'Email not allowed: firstname.middlename.lastname.department.subdivision@subdomain.example-company-with-a-long-name.com';

test.describe('a screen reader is told', function () {

    test('each code box its name, and the boxes their group', async function ({page}) {
        await page_open(page, '/auth/magic-link/confirm');
        await code_boxes_expect_named(page.getByRole('group', {name: 'Enter your code'}), 6);

        await view_draw(page, '/auth/email-verify/sent');
        await code_boxes_expect_named(page.getByRole('group', {name: 'Verification code'}), 6);
    });

    test('each code box of confirm its name, and the line above it names their group', async function ({page}) {
        const {email} = await sign_up_with_primary(page, {is_code_mailed: true});
        await page_open(page, '/auth/confirm');
        await code_boxes_expect_named(page.getByRole('group', {name: `Enter the code we sent to ${email}.`}), 6);
    });

    test('the photo picker is a button named Upload photo', async function ({page}) {
        await sign_up_with_primary(page);
        await page_open(page, '/auth/profile');
        await expect(page.getByRole('button', {name: 'Upload photo'})).toBeVisible();
    });

    // A block shown by the script is told only when it carries its role
    // before it shows: every error is an alert, every notice of a save a
    // status. Read over the whole page, the views not shown too.
    test('every error block is an alert, every notice a status', async function ({page}) {
        await page_open(page, '/auth/sign-in');
        expect(await page.evaluate(blocks_without_role_find)).toEqual([]);
    });

    test('an error the moment it appears, and the field it is about; the mark goes with the error', async function ({page}) {
        await page_open(page, '/auth/password-reset');
        const field = page.locator('#pr-email');
        await page.getByRole('button', {name: 'Send reset link'}).click();
        await expect(page.getByRole('alert')).toHaveText('Please enter your email address');
        await expect(field).toHaveAttribute('aria-invalid', 'true');
        await expect(field).toHaveAccessibleDescription('Please enter your email address');

        await field.fill('someone@authwall.test');
        await page.getByRole('button', {name: 'Send reset link'}).click();
        await expect(page.getByRole('heading', {name: 'Check your email'})).toBeVisible();
        await expect(field).not.toHaveAttribute('aria-invalid');
        await expect(field).not.toHaveAttribute('aria-describedby');
    });

    test('of two passwords that differ, the second is the field in error, and no other', async function ({page}) {
        await page_open(page, '/auth/sign-up');
        await page.locator('#su-email').fill('two@authwall.test');
        await page.locator('#su-pass').fill('pass1234');
        await page.locator('#su-pass2').fill('pass12345');
        await page.getByRole('button', {name: 'Create account'}).click();
        await expect(page.getByRole('alert')).toHaveText('Passwords do not match');
        await expect(page.locator('#su-pass2')).toHaveAttribute('aria-invalid', 'true');
        await expect(page.locator('#su-pass2')).toHaveAccessibleDescription('Passwords do not match');
        for (const id of ['#su-email', '#su-user', '#su-pass']) {
            await expect(page.locator(id)).not.toHaveAttribute('aria-invalid');
        }
    });

    test('a code short of digits: every box of it is in error', async function ({page}) {
        await page_open(page, '/auth/magic-link/confirm');
        const boxes = page.locator('[data-view="magic-confirm"] .otp-input');
        await boxes.nth(0).fill('1');
        await boxes.nth(1).fill('2');
        await page.getByTestId('magic-confirm-submit').click();
        await expect(page.getByRole('alert')).toHaveText('Please enter all 6 digits of the code');
        for (let i = 0; i < 6; i++) {
            await expect(boxes.nth(i)).toHaveAttribute('aria-invalid', 'true');
            await expect(boxes.nth(i)).toHaveAccessibleDescription('Please enter all 6 digits of the code');
        }
    });

    // The page's own check names the fields it found empty; a refusal from
    // Authwall, whose words may be about anything, is told and marks none.
    test('of the password fields left empty, each is in error, and the one filled is not', async function ({page}) {
        await sign_up_with_primary(page);
        await page_open(page, '/auth/profile');
        await page.getByTestId('profile-new-password-confirm').fill('pass5678');
        await page.getByTestId('profile-password-submit').click();
        await expect(page.getByRole('alert')).toHaveText('Please fill in all fields');
        for (const id of ['profile-current-password', 'profile-new-password']) {
            await expect(page.getByTestId(id)).toHaveAttribute('aria-invalid', 'true');
        }
        await expect(page.getByTestId('profile-current-password')).toHaveAccessibleDescription('Please fill in all fields');

        // The error first, then what the field says of itself.
        await expect(page.getByTestId('profile-new-password')).toHaveAccessibleDescription('Please fill in all fields At least 8 characters');
        await expect(page.getByTestId('profile-new-password-confirm')).not.toHaveAttribute('aria-invalid');

        await page.getByTestId('profile-current-password').fill('pass1234');
        await page.getByTestId('profile-new-password').fill('wrong5678');
        await page.getByTestId('profile-password-submit').click();
        await expect(page.getByRole('alert')).toHaveText('New passwords do not match');
        await expect(page.getByTestId('profile-new-password-confirm')).toHaveAttribute('aria-invalid', 'true');
        for (const id of ['profile-current-password', 'profile-new-password']) {
            await expect(page.getByTestId(id)).not.toHaveAttribute('aria-invalid');
        }
    });

    test('a refusal from Authwall is told, and marks no field', async function ({page}) {
        await sign_up_with_primary(page);
        await page_open(page, '/auth/email-change/request');
        const field = page.getByTestId('email-change-email');
        await field.fill('not-an-address');
        await page.getByTestId('email-change-submit').click();
        await expect(page.getByRole('alert')).toBeVisible();
        await expect(field).not.toHaveAttribute('aria-invalid');
    });

    test('a save done, as a status', async function ({page}) {
        await sign_up_with_primary(page);
        await page_open(page, '/auth/profile');
        await page.locator('#p-name').fill('Ada Lovelace');
        await page.getByRole('button', {name: 'Save changes'}).click();
        await expect(page.getByRole('status').filter({hasText: 'Profile saved.'})).toBeVisible();
    });

    test('a token copied, or not, as a status', async function ({page}) {
        await sign_up_with_primary(page);
        await page.route(v => v.pathname === '/auth/status', status_with_a_token);
        await page.route(v => v.pathname === '/auth/personal-access-tokens', token_made);
        await page_open(page, '/auth/personal-access-tokens');
        await page.locator('#pat-label').fill('My laptop');
        await page.getByRole('button', {name: 'Create token'}).click();
        await page.getByRole('button', {name: 'Copy token'}).click();
        await expect(page.getByRole('status').filter({hasText: /^(Token copied|Copy failed: select the token manually)$/})).toBeVisible();
    });

});

// Small text is read at 4.5 to 1 or more against what is behind it, on the
// white card, on the grey rows, and on a row under the pointer.
test.describe('the light text reads 4.5 to 1', function () {

    test('on sign-in: the divider and a placeholder', async function ({page}) {
        await page_open(page, '/auth/sign-in');
        const found = [
            await text_contrast_read(page.locator('[data-flow-divider="signin-magic"]'), ''),
            await text_contrast_read(page.getByTestId('signin-username'), '::placeholder'),
        ];
        expect(found.filter(v => v.ratio < 4.5)).toEqual([]);
    });

    test('on the profile: a section title, the address under the name, and "Not connected", under the pointer too', async function ({page}) {
        await sign_up_with_primary(page);
        await page_open(page, '/auth/profile');
        const row = page.locator('.connection-item', {has: page.getByText('Not connected', {exact: true})}).first();
        const not_connected = row.getByText('Not connected', {exact: true});
        const found = [
            await text_contrast_read(page.getByText('Connected identities', {exact: true}), ''),
            await text_contrast_read(page.locator('#p-uid'), ''),
            await text_contrast_read(not_connected, ''),
        ];
        await not_connected.hover();
        await expect(row).toHaveCSS('background-color', 'rgb(238, 241, 247)');
        found.push(await text_contrast_read(not_connected, ''));
        expect(found.filter(v => v.ratio < 4.5)).toEqual([]);
    });

    test('on tokens: "expires in 3 days", under the pointer too', async function ({page}) {
        await sign_up_with_primary(page);
        await page.route(v => v.pathname === '/auth/status', status_with_a_token);
        await page_open(page, '/auth/personal-access-tokens');
        const warning = page.getByText('expires in 3 days', {exact: true});
        const found = [await text_contrast_read(warning, '')];
        await warning.hover();
        await expect(page.locator('.session-item', {has: warning})).toHaveCSS('background-color', 'rgb(238, 241, 247)');
        found.push(await text_contrast_read(warning, ''));
        expect(found.filter(v => v.ratio < 4.5)).toEqual([]);
    });

});

// The crowded case: the longest error a refusal gets, at a phone's width
// and a desktop's. It wraps inside its block, which stays inside the card,
// and nothing lies over anything else.
test.describe('a long error', function () {

    for (const width of [320, 1280]) {
        for (const [name, text] of [['a long sentence', ERROR_SENTENCE], ['a long address', ERROR_ADDRESS]]) {
            test(`${name} at ${width} px: told, wrapped, and nothing overlaps`, async function ({page}) {
                await page.setViewportSize({width, height: 900});
                await page.route(v => v.pathname === '/auth/status', status_with_error(text));
                await page_open(page, '/auth/sign-in');
                await expect(page.getByTestId('signin-error')).toHaveText(text);
                expect(await page.getByTestId('signin-error').evaluate(alert_overlaps_find)).toEqual([]);
                expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
                await expect(page.getByRole('alert')).toHaveText(text);
            });
        }
    }

});

// Opens a page and waits for it to be drawn: the preloader faded and gone.
async function page_open(page, path)
{
    await page.goto(path);
    await expect(page.locator('#preloader')).toHaveCount(0);
}

// The group holds `count` code boxes, each named by its place: "Digit 1 of
// 6".
async function code_boxes_expect_named(group, count)
{
    await expect(group).toBeVisible();
    const boxes = group.getByRole('textbox');
    await expect(boxes).toHaveCount(count);
    for (let i = 0; i < count; i++) {
        await expect(boxes.nth(i)).toHaveAccessibleName(`Digit ${i + 1} of ${count}`);
    }
}

// The text's colour against the first background behind it, and its ratio.
async function text_contrast_read(locator, pseudo)
{
    return locator.evaluate(text_contrast_in_page, pseudo);
}

// In the page: the text colour of `el` (or of its placeholder), the first
// opaque background behind it, and their contrast, by WCAG's luminance.
function text_contrast_in_page(el, pseudo)
{
    function rgb_parse(value) {
        return value.match(/[\d.]+/g).map(Number);
    }
    function channel_linear(value) {
        const c = value/255;
        return (c <= 0.03928) ? c/12.92 : ((c + 0.055)/1.055)**2.4;
    }
    function luminance([r, g, b]) {
        return 0.2126*channel_linear(r) + 0.7152*channel_linear(g) + 0.0722*channel_linear(b);
    }
    let background = 'rgb(255, 255, 255)';

    const color = getComputedStyle(el, pseudo || null).color;
    for (let node = el; node; node = node.parentElement) {
        const value = getComputedStyle(node).backgroundColor;
        if (rgb_parse(value)[3] !== 0) {
            background = value;
            break;
        }
    }
    const a = luminance(rgb_parse(color));
    const b = luminance(rgb_parse(background));
    const ratio = (Math.max(a, b) + 0.05)/(Math.min(a, b) + 0.05);
    return {text: el.textContent.trim() || el.placeholder, color, background, ratio: Math.round(ratio*100)/100};
}

// In the page: the error and notice blocks a screen reader would not be told
// of, by id. An error is an alert; a notice of a save, or the words of a
// token made, a status.
function blocks_without_role_find()
{
    const errors = Array.from(document.querySelectorAll('.alert-error')).filter(v => v.getAttribute('role') !== 'alert');
    const notices = Array.from(document.querySelectorAll('.alert-success, #pat-copy-feedback')).filter(v => !v.matches('[role="status"]') && !v.querySelector('[role="status"]'));
    return [...errors, ...notices].map(v => v.id);
}

// In the page: what lies over what in an error block and around it: its
// icon and its words, its words and its edge, the block and the card, the
// block and each control beside it.
function alert_overlaps_find(alert)
{
    function boxes_overlap(a, b) {
        return (a.left < b.right) && (b.left < a.right) && (a.top < b.bottom) && (b.top < a.bottom);
    }
    const out = [];
    const box = alert.getBoundingClientRect();
    const icon = alert.querySelector('svg').getBoundingClientRect();
    const words = alert.querySelector('span').getBoundingClientRect();
    const card = alert.closest('.card').getBoundingClientRect();
    if (boxes_overlap(icon, words)) {
        out.push('the icon lies over the words');
    }
    if ((words.right > box.right) || (words.bottom > box.bottom)) {
        out.push(`the words leave the block: ${Math.round(words.right)} > ${Math.round(box.right)}`);
    }
    if ((box.left < card.left) || (box.right > card.right)) {
        out.push(`the block leaves the card: ${Math.round(box.right)} > ${Math.round(card.right)}`);
    }
    for (const sibling of alert.parentElement.children) {
        if ((sibling !== alert) && sibling.checkVisibility() && boxes_overlap(box, sibling.getBoundingClientRect())) {
            out.push(`the block lies over ${sibling.tagName.toLowerCase()}#${sibling.id}`);
        }
    }
    return out;
}

// The status of a sign-in refused with `text`.
function status_with_error(text)
{
    return async function (route) {
        const response = await route.fetch();
        const status = await response.json();
        status.error = text;
        await route.fulfill({response, json: status});
    };
}

// The status with personal access tokens turned on, and a token that ends
// in three days.
async function status_with_a_token(route)
{
    const response = await route.fetch();
    const status = await response.json();
    status.actions.can_manage_personal_access_tokens = true;
    status.personal_access_tokens = [{uid: 'pat1', label: 'My laptop', token_prefix: 'awp_7Hk2Qm9x', last_used_ip: null, last_used_at: null, expires_at: new Date(Date.now() + 3*86400000 - 60000).toISOString()}];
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

const bcrypt = require('bcrypt');
const open_e2e_db = require('./open_e2e_db');
const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// A confirmation covers the one action it was given for. The next one, or
// the same with another address, is refused for want of its own, and the
// confirm view opens for it, as for the first: it showed the refusal alone,
// with nowhere to confirm.
test.describe('an action asked after another one was confirmed opens the confirm view', function () {

    test('an address with a typo confirmed, then the right one', async function ({page}) {
        const {user_id, email} = await address_none(page);
        await address_add(page, `tpyo.${email}`);
        await ask_expect(page, `Adding tpyo.${email} needs the owner: confirm it is you, then add it again`);
        await password_confirm(page, '/auth/profile');

        await address_add(page, `typo.${email}`);
        await ask_expect(page, `Adding typo.${email} needs the owner: confirm it is you, then add it again`);
        await password_confirm(page, '/auth/profile');
        await address_add(page, `typo.${email}`);
        await page.waitForURL(v => v.pathname === '/auth/email-verify/sent');
        await using db = open_e2e_db();
        expect(await db('user_identities').where({user_id, type: 'email'}).pluck('value')).toEqual([`typo.${email}`]);
    });

    test('the same on the verify page', async function ({page}) {
        const {email} = await address_none(page);
        await page_open(page, '/auth/email-verify');
        await page.locator('#ev-add-email').fill(`tpyo.${email}`);
        await page.locator('#ev-add-submit').click();
        await password_confirm(page, '/auth/profile');

        await page_open(page, '/auth/email-verify');
        await page.locator('#ev-add-email').fill(`typo.${email}`);
        await page.locator('#ev-add-submit').click();
        await ask_expect(page, `Adding typo.${email} needs the owner: confirm it is you, then add it again`);
    });

    test('a first password confirmed, then another one typed', async function ({page}) {
        const {user_id} = await sign_up_with_primary(page);
        await using db = open_e2e_db();
        await db('users').where({id: user_id}).update({password_hash: null});
        await page_open(page, '/auth/profile');
        await password_set(page, 'first-pass-123');
        await code_confirm(page, user_id);

        await password_set(page, 'other-pass-456');
        await ask_expect(page, 'Setting a first password needs the owner: confirm it is you, then set it again');
    });

    test('an email change confirmed, then another address', async function ({page}) {
        const {email} = await sign_up_with_primary(page, {primary: false});
        await address_change(page, `tpyo.${email}`);
        await password_confirm(page, '/auth/email-change/request');

        await address_change(page, `typo.${email}`);
        await ask_expect(page, `Your account has no verified primary address to approve the change to typo.${email}: confirm it is you to continue`);
    });

    test('a disconnect confirmed, then an address removed, then the account', async function ({page}) {
        const {user_id, email} = await sign_up_with_primary(page);
        const second = `second.${email}`;
        await using db = open_e2e_db();
        const now = new Date();
        await db('user_identities').insert([
            {uid: `awident_h${user_id}`, user_id, type: 'oauth_github', value: 'gh-user', value_normalized: `gh-${user_id}`, created_at: now, updated_at: now, verified_at: now},
            {uid: `awident_s${user_id}`, user_id, type: 'email', value: second, value_normalized: second, created_at: now, updated_at: now, verified_at: now},
        ]);
        await page_open(page, '/auth/profile');
        await connection_press(page, 'GitHub', 'Disconnect');
        await password_confirm(page, '/auth/profile');

        await connection_press(page, second, 'Remove');
        await ask_expect(page, `Removing ${second} needs the owner: confirm it is you, then remove it again`);
        await password_confirm(page, '/auth/profile');

        await account_remove(page);
        await ask_expect(page, 'Removing your account takes two steps: first, your password');
    });

    test('the account\'s removal left at its second step, then asked again', async function ({page}) {
        await sign_up_with_primary(page);
        await page_open(page, '/auth/profile');
        await account_remove(page);
        await page.getByTestId('confirm-password').fill('pass1234');
        await page.getByTestId('confirm-password-submit').click();
        await ask_expect(page, /^Second step:/);
        await page.getByRole('link', {name: 'Back to profile'}).click();

        await account_remove(page);
        await ask_expect(page, /^Second step:/);
        await expect(page.getByTestId('confirm-code')).toBeVisible();
    });

});

// The other way round: an action refused for a reason of its own says it,
// though the same action, asked before, still waits to be confirmed. The
// confirm view opened for that old ask in place of the reason.
test.describe('an action refused for its own reason says it, the same one still waiting', function () {

    test('an address that is none', async function ({page}) {
        const {email} = await address_none(page);
        await address_add(page, `ann.${email}`);
        await ask_expect(page, `Adding ann.${email} needs the owner: confirm it is you, then add it again`);

        await address_add(page, 'ann-at-corp');
        await expect(page.locator('#p-add-email-error-msg')).toHaveText('Invalid email');
        await expect(page.getByTestId('profile-view')).toBeVisible();
    });

    test('a first password the server refuses', async function ({page}) {
        const {user_id} = await sign_up_with_primary(page);
        await using db = open_e2e_db();
        await db('users').where({id: user_id}).update({password_hash: null});
        await page_open(page, '/auth/profile');
        await password_set(page, 'first-pass-123');
        await ask_expect(page, 'Setting a first password needs the owner: confirm it is you, then set it again');

        await page_open(page, '/auth/profile');
        await password_set(page, 'short');
        await expect(page.locator('#p-chpw-error-msg')).toContainText('at least');
        await expect(page.getByTestId('profile-view')).toBeVisible();
    });

});

// The confirm view is open, and names this ask.
async function ask_expect(page, words)
{
    await expect(page.getByTestId('confirm-view')).toBeVisible();
    await expect(page.getByTestId('confirm-reason')).toHaveText(words);
}

// Opens a page and waits for it to be drawn: the preloader faded and gone.
async function page_open(page, path)
{
    await page.goto(path);
    await expect(page.locator('#preloader')).toHaveCount(0);
}

// An account with a password and no address.
async function address_none(page)
{
    const {user_id, email} = await sign_up_with_primary(page, {primary: false});
    await using db = open_e2e_db();
    await db('user_identities').where({user_id, type: 'email'}).delete();
    return {user_id, email};
}

async function address_add(page, email)
{
    await page_open(page, '/auth/profile');
    await page.locator('#p-add-email-input').fill(email);
    await page.locator('#p-add-email-submit').click();
}

async function address_change(page, email)
{
    await page_open(page, '/auth/email-change/request');
    await page.getByTestId('email-change-email').fill(email);
    await page.getByTestId('email-change-submit').click();
}

async function password_set(page, password)
{
    await page.getByTestId('profile-new-password').fill(password);
    await page.getByTestId('profile-new-password-confirm').fill(password);
    await page.getByTestId('profile-password-submit').click();
}

async function connection_press(page, text, name)
{
    await page.getByTestId('profile-connections').locator('.connection-item', {hasText: text}).getByRole('button', {name}).click();
}

async function account_remove(page)
{
    await page.getByTestId('profile-remove-confirm').fill('DELETE');
    await page.getByTestId('profile-remove-account').click();
}

// Confirms with the password and waits for the page the action was asked on.
async function password_confirm(page, next)
{
    await page.getByTestId('confirm-password').fill('pass1234');
    await page.getByTestId('confirm-password-submit').click();
    await page.waitForURL(v => v.pathname === next);
    await expect(page.locator('#preloader')).toHaveCount(0);
}

// The e2e mailer delivers nothing: the mailed code is set to one the test
// knows.
async function code_confirm(page, user_id)
{
    await expect(page.getByTestId('confirm-code')).toBeVisible();
    await using db = open_e2e_db();
    await db('confirm_codes').where({user_id}).update({code_hash: bcrypt.hashSync('246810', 4)});
    const digits = page.getByTestId('confirm-code').locator('.otp-input');
    for (let i = 0; i < 6; i++) {
        await digits.nth(i).fill('246810'[i]);
    }
    await page.getByTestId('confirm-code-submit').click();
    await page.waitForURL(v => v.pathname === '/auth/profile');
    await expect(page.locator('#preloader')).toHaveCount(0);
}

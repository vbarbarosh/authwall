const open_e2e_db = require('./open_e2e_db');
const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// Two tabs of one browser share the session, and the one ask it keeps: a
// proof typed in a tab approves the action that tab shows, or nothing
// (AW-139).
test.describe('the confirm page approves the action it shows', function () {

    test('a password typed under a disconnect does not count for the account removal another tab asked for meanwhile', async function ({page, context}) {
        const {user_id} = await sign_up_with_primary(page);
        const now = new Date();
        await using db = open_e2e_db();
        await db('user_identities').insert({uid: `awident_gh${user_id}`, user_id, type: 'oauth_github', value: 'gh-user', value_normalized: `gh-${user_id}`, created_at: now, updated_at: now, verified_at: now});

        // The first tab: disconnecting GitHub asks to confirm.
        await page.goto('/auth/profile');
        const github = page.getByTestId('profile-connections').locator('.connection-item', {hasText: 'GitHub'});
        await github.getByRole('button', {name: 'Disconnect'}).click();
        await expect(page.getByTestId('confirm-reason')).toHaveText('Disconnecting GitHub needs the owner: confirm it is you, then disconnect it again');

        // Another tab: removing the account asks to confirm, in its place.
        const other = await context.newPage();
        await other.goto('/auth/profile');
        await other.getByTestId('profile-remove-confirm').fill('DELETE');
        await other.getByTestId('profile-remove-account').click();
        await expect(other.getByTestId('confirm-reason')).toHaveText('Removing your account takes two steps: first, your password');

        // The first tab still shows the disconnect; the password goes under it.
        await expect(page.getByTestId('confirm-reason')).toHaveText('Disconnecting GitHub needs the owner: confirm it is you, then disconnect it again');
        await page.getByTestId('confirm-password').fill('pass1234');
        await page.getByTestId('confirm-password-submit').click();
        await expect(page.locator('#cf-error-msg')).toHaveText('Nothing was confirmed: another action is now waiting, check what it is before you confirm');
        await expect(page.getByTestId('confirm-reason')).toHaveText('Removing your account takes two steps: first, your password');
        await expect(page.getByTestId('confirm-password')).toHaveValue('');
        const status = await (await page.request.get('/auth/status')).json();
        expect(status.confirmed).toBe(false);
        expect(status.confirmed_with).toEqual([]);

        // The disconnect, asked again and confirmed as shown, goes through.
        await page.goto('/auth/profile');
        await github.getByRole('button', {name: 'Disconnect'}).click();
        await expect(page.getByTestId('confirm-reason')).toHaveText('Disconnecting GitHub needs the owner: confirm it is you, then disconnect it again');
        await page.getByTestId('confirm-password').fill('pass1234');
        await page.getByTestId('confirm-password-submit').click();
        await page.waitForURL(v => v.pathname === '/auth/profile');
        await github.getByRole('button', {name: 'Disconnect'}).click();
        await expect(github.getByRole('button', {name: 'Disconnect'})).toHaveCount(0);
        expect(await db('user_identities').where({user_id, type: 'oauth_github'}).first()).toBeUndefined();
        expect(await db('users').where({id: user_id}).first()).toBeTruthy();
    });

    test('"Sign in again with Google" names the action the page shows', async function ({page}) {
        const {user_id} = await sign_up_with_primary(page);
        const now = new Date();
        await using db = open_e2e_db();
        await db('user_identities').insert({uid: `awident_g${user_id}`, user_id, type: 'oauth_google', value: `g${user_id}`, value_normalized: `g${user_id}`, created_at: now, updated_at: now, verified_at: now});
        await db('users').where({id: user_id}).update({password_hash: null});

        await page.goto('/auth/profile');
        await page.getByTestId('profile-remove-confirm').fill('DELETE');
        await page.getByTestId('profile-remove-account').click();
        await expect(page.getByTestId('confirm-reason')).toHaveText('Removing your account takes two steps: first, the code we sent to your email');
        const status = await (await page.request.get('/auth/status')).json();
        await expect(page.getByTestId('confirm-provider-oauth_google')).toHaveAttribute('href', `/auth/google?confirm=1&confirmation_uid=${status.confirmation.uid}`);
    });

});

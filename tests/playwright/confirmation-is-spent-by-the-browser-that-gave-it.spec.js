const open_e2e_db = require('./open_e2e_db');
const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// A confirmation is spent by the browser that gave it: with the key it got
// at sign-in or with its proof, a cookie for Authwall's own pages (AW-139).
test.describe('the browser\'s key', function () {

    test('is a cookie for /auth that the page\'s script cannot read', async function ({page, context}) {
        await sign_up_with_primary(page);
        await page.goto('/auth/profile');

        const keys = (await context.cookies()).filter(v => v.name.endsWith('.browser'));
        expect(keys.map(v => [v.path, v.httpOnly, v.sameSite])).toEqual([['/auth', true, 'Lax']]);
        expect(await page.evaluate(() => document.cookie)).not.toContain('.browser=');
    });

    // The state of a browser that signed in at another host of the cookie's
    // domain: the session, and no key.
    test('a browser without it is asked to confirm again; the proof gives the key, and the action goes through', async function ({page, context}) {
        const {user_id} = await sign_up_with_primary(page);
        const now = new Date();
        await using db = open_e2e_db();
        await db('user_identities').insert({uid: `awident_gh${user_id}`, user_id, type: 'oauth_github', value: 'gh-user', value_normalized: `gh-${user_id}`, created_at: now, updated_at: now, verified_at: now});

        await page.goto('/auth/profile');
        const github = page.getByTestId('profile-connections').locator('.connection-item', {hasText: 'GitHub'});
        await github.getByRole('button', {name: 'Disconnect'}).click();
        await page.getByTestId('confirm-password').fill('pass1234');
        await page.getByTestId('confirm-password-submit').click();
        await page.waitForURL(v => v.pathname === '/auth/profile');

        await context.clearCookies({name: /\.browser$/});
        await github.getByRole('button', {name: 'Disconnect'}).click();
        await expect(page.getByTestId('confirm-reason')).toHaveText('Disconnecting GitHub needs the owner: confirm it is you, then disconnect it again');
        expect(await db('user_identities').where({user_id, type: 'oauth_github'}).first()).toBeTruthy();

        await page.getByTestId('confirm-password').fill('pass1234');
        await page.getByTestId('confirm-password-submit').click();
        await page.waitForURL(v => v.pathname === '/auth/profile');
        expect((await context.cookies()).filter(v => v.name.endsWith('.browser'))).toHaveLength(1);
        await github.getByRole('button', {name: 'Disconnect'}).click();
        await expect(github.getByRole('button', {name: 'Disconnect'})).toHaveCount(0);
    });

});

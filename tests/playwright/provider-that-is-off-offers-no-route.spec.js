const open_e2e_db = require('./open_e2e_db');
const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// A provider the operator turned off keeps its row in the profile, but its
// routes are not mounted: the page offers no Disconnect for it and no
// "Sign in again with" it. The e2e server has GitHub and Google on and
// Facebook off.
test.describe('a provider that is off offers no route', function () {

    test('the profile offers Disconnect for GitHub, not for Facebook', async function ({page}) {
        const {user_id} = await sign_up_with_primary(page);
        await link_identities(user_id, ['oauth_github', 'oauth_facebook']);

        await page.goto('/auth/profile');
        const connections = page.getByTestId('profile-connections');
        await expect(connections.locator('.connection-item', {hasText: 'GitHub'}).getByRole('button', {name: 'Disconnect'})).toBeVisible();
        const facebook = connections.locator('.connection-item', {hasText: 'Facebook'});
        await expect(facebook.getByText('Linked')).toBeVisible();
        await expect(facebook.getByRole('button', {name: 'Disconnect'})).toHaveCount(0);
    });

    test('the confirm view offers a sign-in again with Google, not with Facebook', async function ({page}) {
        const {user_id} = await sign_up_with_primary(page);
        await link_identities(user_id, ['oauth_google', 'oauth_facebook']);
        await using db = open_e2e_db();
        await db('users').where({id: user_id}).update({password_hash: null});

        await page.goto('/auth/confirm');
        await expect(page.getByTestId('confirm-provider-oauth_google')).toHaveText('Sign in again with Google');
        await expect(page.getByTestId('confirm-provider-oauth_facebook')).toHaveCount(0);
    });

    test('with no other way, the confirm view says there is nothing to confirm with', async function ({page}) {
        const {user_id} = await sign_up_with_primary(page);
        await link_identities(user_id, ['oauth_facebook']);
        await using db = open_e2e_db();
        await db('users').where({id: user_id}).update({password_hash: null});
        // No mailer: no code to the primary address.
        await page.route('**/auth/status', async function (route) {
            const response = await route.fetch();
            const status = await response.json();
            status.actions = {...status.actions, can_change_email: false};
            await route.fulfill({response, json: status});
        });

        await page.goto('/auth/confirm');
        await expect(page.getByText('Your account has nothing to confirm with here')).toBeVisible();
        await expect(page.getByTestId('confirm-provider-oauth_facebook')).toHaveCount(0);
        await expect(page.getByTestId('confirm-password')).toBeHidden();
    });

});

async function link_identities(user_id, types)
{
    await using db = open_e2e_db();
    const now = new Date();
    for (const type of types) {
        await db('user_identities').insert({uid: `awident_${type}${user_id}`, user_id, type, value: `${type}-${user_id}`, value_normalized: `${type}-${user_id}`, created_at: now, updated_at: now, verified_at: now});
    }
}

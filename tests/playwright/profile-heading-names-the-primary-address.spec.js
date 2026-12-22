const open_e2e_db = require('./open_e2e_db');
const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// An email change makes the primary address the account's newest one: the
// heading named the oldest, another address of the account.
test('the profile\'s heading names the primary address, not the oldest one', async function ({page}) {
    const {user_id} = await sign_up_with_primary(page);
    const primary = `ann-${user_id}@new.test`;
    const now = new Date();
    await using db = open_e2e_db();
    await db('user_identities').where({user_id}).update({primary_at: null});
    await db('user_identities').insert({uid: `awident_new${user_id}`, user_id, type: 'email', value: primary, value_normalized: primary, created_at: now, updated_at: now, verified_at: now, primary_at: now});

    await page.goto('/auth/profile');
    await expect(page.getByTestId('profile-connections').locator('.connection-item', {hasText: primary})).toContainText('Primary');
    await expect(page.locator('#p-uid')).toHaveText(primary);
});

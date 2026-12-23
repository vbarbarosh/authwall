const open_e2e_db = require('./open_e2e_db');
const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// See tests/api/stories/linked_account_goes_by_its_address.md.
test('the profile names a linked account by its address, and by its number where the provider gave none', async function ({page}) {
    const {user_id} = await sign_up_with_primary(page);

    // The accounts stay in the e2e database from one run to the next: numbers of this run's own.
    const google_sub = `109876${Date.now()}${user_id}`;
    const twitter_sub = `1234${Date.now()}${user_id}`;
    const now = new Date();
    const row = {user_id, created_at: now, updated_at: now, verified_at: now};
    await using db = open_e2e_db();
    await db('user_identities').insert([
        {...row, uid: `awident_google${user_id}`, type: 'oauth_google', value: google_sub, value_normalized: google_sub, provider_emails: '["ann@corp.test"]'},
        {...row, uid: `awident_twitter${user_id}`, type: 'oauth_twitter', value: twitter_sub, value_normalized: twitter_sub, provider_emails: '[]'},
    ]);

    await page.goto('/auth/profile');
    const connections = page.getByTestId('profile-connections');
    await expect(connections.locator('.connection-item', {hasText: 'Google'}).locator('.connection-value')).toHaveText('ann@corp.test');
    await expect(connections.getByText(twitter_sub)).toBeVisible();
});

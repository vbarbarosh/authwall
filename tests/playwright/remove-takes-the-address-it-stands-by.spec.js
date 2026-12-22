const open_e2e_db = require('./open_e2e_db');
const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// An account with its primary address and a second one, as a connected
// Google account brings: both rows sent one request, and it removed the
// primary, whichever button was pressed.
test('Remove beside the second address takes that one and leaves the primary', async function ({page}) {
    const {user_id, email} = await sign_up_with_primary(page);
    const second = `ann-${user_id}@gmail.test`;
    const now = new Date();
    await using db = open_e2e_db();
    await db('user_identities').insert({uid: `awident_second${user_id}`, user_id, type: 'email', value: second, value_normalized: second, created_at: now, updated_at: now, verified_at: now});

    await page.goto('/auth/profile');
    const connections = page.getByTestId('profile-connections');
    const second_row = connections.locator('.connection-item', {hasText: second});
    await second_row.getByRole('button', {name: 'Remove'}).click();
    await expect(page.getByTestId('confirm-reason')).toHaveText(`Removing ${second} needs the owner: confirm it is you, then remove it again`);
    await page.getByTestId('confirm-password').fill('pass1234');
    await page.getByTestId('confirm-password-submit').click();
    await page.waitForURL(v => v.pathname === '/auth/profile');

    await second_row.getByRole('button', {name: 'Remove'}).click();
    await expect(second_row).toHaveCount(0);
    await expect(connections.locator('.connection-item', {hasText: email})).toContainText('Primary');
    expect(await db('user_identities').where({user_id, type: 'email'}).pluck('value')).toEqual([email]);
});

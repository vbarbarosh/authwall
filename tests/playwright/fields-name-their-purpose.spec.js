const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// The four of the profile said nothing (WCAG 1.3.5, AW-200): a password
// manager was not told the current password from the new one. The boxes of a
// mailed code are tried by mailed-code-filled-in-whole.spec.js.
test('every field a person types in says what it is for', async function ({page}) {
    await sign_up_with_primary(page);
    await page.goto('/auth/profile');
    await expect(page.locator('#preloader')).toHaveCount(0);

    const purposes = await page.evaluate(fields_purposes);
    expect(purposes).toMatchObject({
        'p-name': 'name',
        'p-curpass': 'current-password',
        'p-newpass': 'new-password',
        'p-newpass2': 'new-password',
    });
    expect(Object.keys(purposes).filter(v => !purposes[v])).toEqual([]);
});

// In the page: what each field of every view is for, by its id.
function fields_purposes()
{
    const fields = document.querySelectorAll('input[type="text"], input[type="email"], input[type="password"], input[type="tel"]:not(.otp-input)');
    return Object.fromEntries(Array.from(fields).map(v => [v.id, v.getAttribute('autocomplete')]));
}

const sign_in_as_seeded_user = require('./sign_in_as_seeded_user');
const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// A script of the app behind Authwall writes someone else's session for one
// path of its own; the browser sends both cookies there, the planted one
// first. Authwall erases the planted copy and opens the page again: the
// person reaches it as themselves, and the app never sees the other account.
test.describe('a session cookie planted by the app for one path', function () {

    test('is erased, and the person opens the page as themselves', async function ({browser, page}) {
        const mallory_context = await browser.newContext();
        await sign_up_with_primary(await mallory_context.newPage());
        const mallory = (await (await mallory_context.request.get('/auth/status')).json()).user_uid;
        expect(mallory).toBeTruthy();
        const planted = (await mallory_context.cookies()).find(v => v.name === 'authwall.sid').value;
        await mallory_context.close();

        await sign_in_as_seeded_user(page);
        const ann = (await (await page.request.get('/auth/status')).json()).user_uid;
        await page.goto('/');
        await page.evaluate(plant_for_private, planted);

        const response = await page.goto('/private/notes');
        const echo = await response.json();

        expect(new URL(page.url()).pathname).toBe('/private/notes');
        expect(echo.headers['x-auth-user']).toBe(ann);
        expect(echo.headers['x-auth-user']).not.toBe(mallory);
        const sessions = (await page.context().cookies()).filter(v => v.name === 'authwall.sid');
        expect(sessions.map(v => v.path)).toEqual(['/']);
    });

    // Chromium keeps a partitioned cookie apart from the person's own, at "/"
    // too, and only an eraser that says Partitioned reaches it; Firefox and
    // Safari keep none apart, and there the page opens as before.
    test('planted partitioned at "/" and for /private, is erased, and the person opens the page as themselves', async function ({browser, page}) {
        const mallory_context = await browser.newContext();
        await sign_up_with_primary(await mallory_context.newPage());
        const mallory = (await (await mallory_context.request.get('/auth/status')).json()).user_uid;
        const planted = (await mallory_context.cookies()).find(v => v.name === 'authwall.sid').value;
        await mallory_context.close();

        await sign_in_as_seeded_user(page);
        const ann = (await (await page.request.get('/auth/status')).json()).user_uid;
        await page.goto('/');
        await page.evaluate(plant_partitioned, planted);

        const response = await page.goto('/private/notes');
        const echo = await response.json();

        expect(new URL(page.url()).pathname).toBe('/private/notes');
        expect(echo.headers['x-auth-user']).toBe(ann);
        expect(echo.headers['x-auth-user']).not.toBe(mallory);
        const sessions = (await page.context().cookies()).filter(v => v.name === 'authwall.sid');
        expect(sessions.map(v => `${v.path}${v.partitionKey ? ' partitioned' : ''}`)).toEqual(['/']);
    });

});

// Run in the page, as a script of the app would: a second authwall.sid,
// partitioned, at "/" and for /private.
function plant_partitioned(value)
{
    document.cookie = `authwall.sid=${value}; path=/; Secure; SameSite=None; Partitioned`;
    document.cookie = `authwall.sid=${value}; path=/private; Secure; SameSite=None; Partitioned`;
}

// Run in the page, as a script of the app would: a second authwall.sid for
// /private alone.
function plant_for_private(value)
{
    document.cookie = `authwall.sid=${value}; path=/private`;
}

const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

const DAY = 24*60*60*1000;

// A double click on "Revoke" ended two tokens: the first one's row was gone
// before the second click came, and the next token's "Revoke" stood under the
// pointer. A button pressed twice while its post was on its way sent two, and
// said "Personal access token already revoked" of its own success (AW-62).
test.describe('a button pressed twice acts once', function () {

    const lists = [
        {name: 'token', path: '/auth/personal-access-tokens', post: '/auth/personal-access-tokens/revoke', id: 'pat-active', rows: v => v.personal_access_tokens},
        {name: 'session', path: '/auth/sessions', post: '/auth/sessions/revoke', id: 'sessions-others', rows: v => v.sessions},
    ];

    for (const {name, path, post, id, rows} of lists) {
        test(`a double click on Revoke ends the ${name} pointed at, and leaves the next`, async function ({page}) {
            const status = await account_with_rows_of_each_kind(page);
            const revoked = [];
            await page.route(v => v.pathname === post, async function (route) {
                const {uid} = fields_of(route.request());
                revoked.push(uid);
                rows(status).splice(rows(status).findIndex(v => v.uid === uid), 1);
                await route.fulfill({json: {next: path}});
            });
            await page_open(page, path);
            const buttons = page.locator(`#${id}`).getByRole('button', {name: 'Revoke'});
            await expect(buttons).toHaveCount(3);
            const box = await buttons.first().boundingBox();
            await page.mouse.move(box.x + box.width/2, box.y + box.height/2);
            await press(page, 1);
            await expect(buttons).toHaveCount(2);
            await press(page, 2);
            await posts_sent(page);
            expect(revoked).toEqual(['first']);

            // A press of its own ends the next.
            await press(page, 1);
            await expect(buttons).toHaveCount(1);
            expect(revoked).toEqual(['first', 'second']);
        });
    }

    const page_buttons = [
        {name: 'Remove, an address', path: '/auth/profile', post: '/auth/email/remove', find: v => row_of(v, 'second').getByRole('button', {name: 'Remove'})},
        {name: 'Connect, a provider', path: '/auth/profile', post: '/auth/google/connect', find: v => row_of(v, 'Google').getByRole('button', {name: 'Connect'})},
        {name: 'Disconnect, a provider', path: '/auth/profile', post: '/auth/github/disconnect', find: v => row_of(v, 'GitHub').getByRole('button', {name: 'Disconnect'})},
        {name: 'Revoke, a session', path: '/auth/sessions', post: '/auth/sessions/revoke', find: v => v.locator('#sessions-others').getByRole('button', {name: 'Revoke'}).first()},
        {name: 'Revoke, a token', path: '/auth/personal-access-tokens', post: '/auth/personal-access-tokens/revoke', find: v => v.locator('#pat-active').getByRole('button', {name: 'Revoke'}).first()},
        {name: '"request another email"', path: '/auth/email-verify/sent', post: '/auth/email-verify/request', find: v => v.getByRole('button', {name: 'request another email'})},
    ];

    for (const {name, path, post, find} of page_buttons) {
        test(`${name}: one post, and the button waits for its answer`, async function ({page}) {
            await account_with_rows_of_each_kind(page);
            const held = await posts_hold(page, post);
            await page_open(page, path);
            const button = find(page);
            await button.focus();
            await page.keyboard.press('Enter');
            await page.keyboard.press('Enter');
            await button.dispatchEvent('click');
            await posts_sent(page);
            expect(held.count).toBe(1);
            await expect(button).toHaveAttribute('aria-disabled', 'true');
            await expect(button).toBeFocused();

            // Refused, the button takes a press again.
            page.once('dialog', v => v.accept());
            held.release();
            await expect(button).not.toHaveAttribute('aria-disabled');
            await expect(button).toBeFocused();
            await page.keyboard.press('Enter');
            await expect.poll(() => held.count).toBe(2);
        });
    }

});

function row_of(page, text)
{
    return page.getByTestId('profile-connections').locator('.connection-item', {hasText: text});
}

// Opens a page and waits for it to be drawn: the preloader faded and gone.
async function page_open(page, path)
{
    await page.goto(path);
    await expect(page.locator('#preloader')).toHaveCount(0);
}

// One click where the pointer is; `count` is 2 for the second half of a
// double click, as the browser counts them.
async function press(page, count)
{
    await page.mouse.down({clickCount: count});
    await page.mouse.up({clickCount: count});
}

// Waits until every post the page has sent so far has reached the test: a
// request of the test's own goes the same way after them.
async function posts_sent(page)
{
    await page.evaluate(() => fetch('/auth/status'));
}

function fields_of(request)
{
    const body = request.postData();
    return body.startsWith('{') ? JSON.parse(body) : Object.fromEntries(new URLSearchParams(body));
}

// An account with a second address, one still to confirm, a provider, three
// other sessions, three access tokens, and a letter that may be asked for
// again; returns the status the page is answered with. The rows are the
// page's to draw: no post of this test reaches Authwall.
async function account_with_rows_of_each_kind(page)
{
    await sign_up_with_primary(page);
    const status = await (await page.request.get('/auth/status')).json();
    const now = Date.now();
    const verified_at = new Date(now).toISOString();
    const expires_at = new Date(now + 90*DAY).toISOString();
    const [session] = status.sessions;
    const uids = ['first', 'second', 'third'];
    status.providers.push({uid: 'second', type: 'email', value: 'second@authwall.test', verified_at, primary_at: null});
    status.providers.push({uid: 'unconfirmed', type: 'email', value: 'unconfirmed@authwall.test', verified_at: null, primary_at: null});
    status.providers.push({uid: 'github', type: 'oauth_github', value: '1', provider_email: 'ada@authwall.test', verified_at});
    status.sessions.push(...uids.map(v => ({...session, uid: v})));
    status.actions.can_manage_personal_access_tokens = true;
    status.personal_access_tokens = uids.map(v => ({uid: v, label: v, token_prefix: `awp_${v}`, last_used_ip: null, last_used_at: null, expires_at}));
    status.confirm_email = {expires_at: new Date(now + 5*60*1000).toISOString(), resend_available_at: new Date(now - 1000).toISOString()};
    await page.route(v => v.pathname === '/auth/status', v => v.fulfill({json: status}));
    return status;
}

// Holds the posts to `path` until release(), counts them, and refuses each.
async function posts_hold(page, path)
{
    const gate = Promise.withResolvers();
    const out = {count: 0, release: gate.resolve};
    await page.route(v => v.pathname === path, async function (route) {
        out.count++;
        await gate.promise;
        await route.fulfill({status: 400, json: {error: 'Refused by the test'}});
    });
    return out;
}

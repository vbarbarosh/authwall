const bcrypt = require('bcrypt');
const crypto = require('crypto');
const open_e2e_db = require('./open_e2e_db');
const {test, expect} = require('@playwright/test');

const DAY = 24*60*60*1000;
const ASK = 'An account already uses this address and never confirmed it. Yours? Sign in with its password and confirm the address. Not yours? Start a new account: that one is removed.';
const ASK_GOOGLE = 'An account already uses this address and never confirmed it. Yours? Sign in with its password, then connect Google from your profile. Not yours? Start a new account: that one is removed.';
const ASK_CONNECT = 'An account already uses this address and never confirmed it. Yours? Sign in to it with its password. Not yours? Connect anyway: that one is removed.';
const ASK_CHANGE = 'An account already uses this address and never confirmed it. Yours? Sign in to it with its password. Not yours? Change anyway: that one is removed.';

// A sign-in by link, by code or with a provider that would remove the
// account holding the address unconfirmed asks whose it is first, and so
// do a provider connected from the profile and the link of an email change
// (the story mailbox_proof_asks_before_it_removes_an_account). The e2e
// mailer delivers nothing, so each test plants a token or a code it knows.
test.describe('a proof of the mailbox asks before it removes an account', function () {

    // Someone signs up with an address and a password, confirms nothing,
    // and weeks pass; the browser is then a new one.
    async function sign_up_weeks_ago(page, db) {
        const email = `ask${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@authwall.test`;
        const status = await (await page.request.get('/auth/status')).json();
        await page.request.post('/auth/sign-up', {form: {email, password: 'pass1234', password_confirm: 'pass1234', _csrf: status.csrf_token}});
        const {user_id} = await db('user_identities').where({type: 'email', value_normalized: email}).first();
        const then = new Date(Date.now() - 30*DAY);
        await db('user_identities').where({user_id}).update({created_at: then});
        await db('email_verify_tokens').where({user_id}).update({created_at: then, expires_at: then});
        await page.context().clearCookies();
        return {email, user_id};
    }

    async function insert_magic_link(db, email) {
        const token = crypto.randomBytes(16).toString('hex');
        const token_hash = crypto.createHash('sha256').update(token).digest('base64url');
        const now = new Date();
        await db('magic_links').insert({email, email_normalized: email, token_hash, created_at: now, updated_at: now, expires_at: new Date(Date.now() + 10*60*1000)});
        return token;
    }

    // Someone else, signed in with an address and a password of their own.
    async function sign_up(page, db) {
        const email = `bea${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@authwall.test`;
        const status = await (await page.request.get('/auth/status')).json();
        await page.request.post('/auth/sign-up', {form: {email, password: 'pass1234', password_confirm: 'pass1234', _csrf: status.csrf_token}});
        const {user_id} = await db('user_identities').where({type: 'email', value_normalized: email}).first();
        return {email, user_id};
    }

    // An email change to `email`, approved, its confirmation link mailed.
    async function insert_email_change(db, user_id, email) {
        const token = crypto.randomBytes(16).toString('hex');
        const token_hash = crypto.createHash('sha256').update(token).digest('base64url');
        const now = new Date();
        await db('email_change_tokens').insert({user_id, email, email_normalized: email, token_hash, approved_at: now, created_at: now, updated_at: now, expires_at: new Date(Date.now() + 10*60*1000)});
        return token;
    }

    // Each part under the one above it, inside the card, nothing wider than the page.
    // Measured once the page is up: a view's texts are set under the preloader,
    // before the view is shown, and a part has no box there.
    async function expect_stacked(page, test_ids) {
        await expect(page.locator('#preloader')).toHaveCount(0);
        const boxes = [];
        for (const test_id of test_ids) {
            boxes.push(await page.getByTestId(test_id).boundingBox());
        }
        for (let i = 1; i < boxes.length; ++i) {
            expect(boxes[i].y).toBeGreaterThanOrEqual(boxes[i - 1].y + boxes[i - 1].height);
        }
        const width = page.viewportSize().width;
        for (const box of boxes) {
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(width);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }

    for (const width of [1280, 320]) {
        test(`the page of the link asks first, and her password signs in to the same account, ${width} px wide`, async function ({page}) {
            await page.setViewportSize({width, height: 800});
            await using db = open_e2e_db();
            const {email, user_id} = await sign_up_weeks_ago(page, db);
            const token = await insert_magic_link(db, email);

            await page.goto(`/auth/magic-link/confirm?token=${token}`);
            await expect(page.getByTestId('link-error')).toHaveText(ASK);
            await expect(page.getByTestId('link-submit')).toHaveText('Sign in with password');
            await expect(page.getByTestId('link-not-mine')).toHaveText('Start a new account');
            await expect_stacked(page, ['link-text', 'link-error', 'link-submit', 'link-not-mine']);
            expect(await db('users').where({id: user_id}).first()).toBeTruthy();

            await page.getByTestId('link-submit').click();
            await expect(page.getByTestId('signin-view')).toBeVisible();
            await expect(page.getByTestId('signin-csrf')).toHaveValue(/.+/);
            await page.getByTestId('signin-username').fill(email);
            await page.getByTestId('signin-password').fill('pass1234');
            await page.getByTestId('signin-submit').click();
            await page.waitForURL(v => v.pathname !== '/auth/sign-in');
            const {user_uid} = await (await page.request.get('/auth/status')).json();
            expect(user_uid).toBe((await db('users').where({id: user_id}).first()).uid);
        });
    }

    test('"Start a new account" on the page of the link removes the account and signs in to a new one', async function ({page}) {
        await using db = open_e2e_db();
        const {email, user_id} = await sign_up_weeks_ago(page, db);
        const token = await insert_magic_link(db, email);

        await page.goto(`/auth/magic-link/confirm?token=${token}`);
        await page.getByTestId('link-not-mine').click();
        await page.waitForURL(v => !v.pathname.startsWith('/auth/magic-link'));

        const status = await (await page.request.get('/auth/status')).json();
        expect(status.authenticated).toBe(true);
        expect(await db('users').where({id: user_id}).first()).toBeUndefined();
        expect((await db('user_identities').where({type: 'email', value_normalized: email}).first()).verified_at).not.toBeNull();
    });

    test('the code page asks the same, and its "Start a new account" sends the code once more', async function ({page}) {
        await page.setViewportSize({width: 320, height: 800});
        await using db = open_e2e_db();
        const {email, user_id} = await sign_up_weeks_ago(page, db);
        await page.goto('/auth/magic-link');
        await page.getByTestId('magic-request-email').fill(email);
        await page.getByTestId('magic-request-submit').click();
        await expect(page.getByTestId('magic-sent-view')).toBeVisible();
        await db('magic_links').where({email_normalized: email}).update({code_hash: await bcrypt.hash('123456', 4)});
        await page.getByTestId('magic-notice-code').click();
        const inputs = page.getByTestId('magic-confirm-view').locator('.otp-input');
        for (let i = 0; i < 6; ++i) {
            await inputs.nth(i).fill('123456'[i]);
        }
        await expect(page.getByTestId('magic-confirm-not-mine')).toBeHidden();

        await page.getByTestId('magic-confirm-submit').click();
        await expect(page.getByTestId('magic-confirm-error')).toHaveText(ASK);
        await expect(page.getByTestId('magic-confirm-not-mine')).toBeVisible();
        await expect_stacked(page, ['magic-confirm-error', 'magic-confirm-submit', 'magic-confirm-not-mine']);
        expect(await db('users').where({id: user_id}).first()).toBeTruthy();

        await page.getByTestId('magic-confirm-not-mine').click();
        await expect(page).not.toHaveURL(/\/auth\/magic-link/);
        expect((await (await page.request.get('/auth/status')).json()).authenticated).toBe(true);
        expect(await db('users').where({id: user_id}).first()).toBeUndefined();
    });

    for (const width of [1280, 320]) {
        test(`the sign-in page after a provider shows the choice, its link through the provider once more, ${width} px wide`, async function ({page}) {
            await page.setViewportSize({width, height: 900});
            const status = await (await page.request.get('/auth/status')).json();
            const asked = {...status, error: ASK_GOOGLE, ask_not_mine: {href: '/auth/google?not_mine=0123456789abcdefghijklmn'}};
            await page.route('/auth/status', v => v.fulfill({contentType: 'application/json', body: JSON.stringify(asked)}));

            await page.goto('/auth/sign-in');
            await expect(page.getByTestId('signin-error')).toHaveText(ASK_GOOGLE);
            await expect(page.getByTestId('signin-not-mine')).toHaveText('Start a new account');
            await expect(page.getByTestId('signin-not-mine')).toHaveAttribute('href', '/auth/google?not_mine=0123456789abcdefghijklmn');
            await expect_stacked(page, ['signin-google', 'signin-error', 'signin-not-mine', 'signin-form']);
        });
    }

    test('a refusal of another kind shows no "Start a new account" on the sign-in page', async function ({page}) {
        const status = await (await page.request.get('/auth/status')).json();
        const refused = {...status, error: 'Invalid credentials', ask_not_mine: null};
        await page.route('/auth/status', v => v.fulfill({contentType: 'application/json', body: JSON.stringify(refused)}));

        await page.goto('/auth/sign-in');
        await expect(page.getByTestId('signin-error')).toHaveText('Invalid credentials');
        await expect(page.getByTestId('signin-not-mine')).toBeHidden();
    });

    for (const width of [1280, 320]) {
        test(`the page of an email change's link asks first, and "Change anyway" removes the account and moves the address, ${width} px wide`, async function ({page}) {
            await page.setViewportSize({width, height: 800});
            await using db = open_e2e_db();
            const ann = await sign_up_weeks_ago(page, db);
            const bea = await sign_up(page, db);
            const token = await insert_email_change(db, bea.user_id, ann.email);

            await page.goto(`/auth/email-change/confirm?token=${token}`);
            await expect(page.getByTestId('link-error')).toHaveText(ASK_CHANGE);
            await expect(page.getByTestId('link-submit')).toHaveText('Confirm new address');
            await expect(page.getByTestId('link-submit')).toBeDisabled();
            await expect(page.getByTestId('link-not-mine')).toHaveText('Change anyway');
            await expect_stacked(page, ['link-text', 'link-error', 'link-submit', 'link-not-mine']);
            expect(await db('users').where({id: ann.user_id}).first()).toBeTruthy();

            await page.getByTestId('link-not-mine').click();
            await page.waitForURL(v => !v.pathname.startsWith('/auth/email-change/confirm'));
            expect(await db('users').where({id: ann.user_id}).first()).toBeUndefined();
            const moved = await db('user_identities').where({type: 'email', value_normalized: ann.email}).first();
            expect(moved.user_id).toBe(bea.user_id);
            expect(moved.verified_at).not.toBeNull();
        });
    }

    for (const width of [1280, 320]) {
        test(`the profile after a provider's connect shows the choice, its link through the provider once more, ${width} px wide`, async function ({page}) {
            await page.setViewportSize({width, height: 900});
            await using db = open_e2e_db();
            await sign_up(page, db);
            const status = await (await page.request.get('/auth/status')).json();
            const asked = {...status, error: ASK_CONNECT, ask_not_mine: {href: '/auth/google?not_mine=0123456789abcdefghijklmn&connect=1'}};
            await page.route('/auth/status', v => v.fulfill({contentType: 'application/json', body: JSON.stringify(asked)}));

            await page.goto('/auth/profile');
            await expect(page.getByTestId('profile-error')).toHaveText(ASK_CONNECT);
            await expect(page.getByTestId('profile-not-mine')).toHaveText('Connect anyway');
            await expect(page.getByTestId('profile-not-mine')).toHaveAttribute('href', '/auth/google?not_mine=0123456789abcdefghijklmn&connect=1');
            await expect_stacked(page, ['profile-error', 'profile-not-mine', 'profile-connections']);
        });
    }

    test('a refusal of another kind shows no "Connect anyway" on the profile', async function ({page}) {
        await using db = open_e2e_db();
        await sign_up(page, db);
        const status = await (await page.request.get('/auth/status')).json();
        const refused = {...status, error: 'This Google account is already linked to another user', ask_not_mine: null};
        await page.route('/auth/status', v => v.fulfill({contentType: 'application/json', body: JSON.stringify(refused)}));

        await page.goto('/auth/profile');
        await expect(page.getByTestId('profile-error')).toHaveText('This Google account is already linked to another user');
        await expect(page.getByTestId('profile-not-mine')).toBeHidden();
    });

});

const pkg = require('../../package.json');
const sign_up_apart = require('./sign_up_apart');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const {test, expect} = require('@playwright/test');

test.describe('auth spa anonymous', function () {

    test('sign-in route exposes the stable sign-in contract', async function ({page}) {
        await page.goto('/auth/sign-in');

        await expect(page.getByTestId('signin-view')).toBeVisible();
        await expect(page.getByTestId('signin-form')).toBeVisible();
        await expect(page.getByTestId('signin-username')).toBeVisible();
        await expect(page.getByTestId('signin-password')).toBeVisible();
        await expect(page.getByTestId('signin-submit')).toBeVisible();
        await expect(page.getByTestId('signin-google')).toBeVisible();
        await expect(page.getByTestId('signin-github')).toBeVisible();
        await expect(page.getByTestId('signin-discord')).toBeVisible();
        await expect(page.getByTestId('version-link')).toHaveText(`authwall v${pkg.version}`);
        await expect(page.getByTestId('version-link')).toHaveAttribute('href', `https://github.com/vbarbarosh/authwall/releases/tag/v${pkg.version}`);
    });

    test('sign-up route exposes oauth entry points', async function ({page}) {
        await page.goto('/auth/sign-up');

        await expect(page.getByTestId('signup-view')).toBeVisible();
        await expect(page.getByTestId('signup-google')).toBeVisible();
        await expect(page.getByTestId('signup-github')).toBeVisible();
        await expect(page.getByTestId('signup-discord')).toBeVisible();
    });

    test('sign-up footer sign-in link returns to sign-in', async function ({page}) {
        await page.goto('/auth/sign-up');

        await page.getByRole('link', {name: 'Sign in'}).click();

        await expect(page).toHaveURL('http://localhost:3000/auth/sign-in');
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await expect(page.getByTestId('signup-view')).toBeHidden();
    });

    test('sign-up route hides email field when email password flow is disabled', async function ({page}) {
        await page.route('/auth/status', function (route) {
            return route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify({
                    error: null,
                    authenticated: false,
                    csrf_token: 'csrf',
                    flows: {
                        password: {
                            allow_username: true,
                            allow_email: false,
                            min_password_length: 8,
                        },
                    },
                }),
            });
        });

        await page.goto('/auth/sign-up');

        await expect(page.getByTestId('signup-view')).toBeVisible();
        await expect(page.getByTestId('signup-email-field')).toBeHidden();
        await expect(page.getByTestId('signup-username-field')).toBeVisible();
    });

    test('email access rules hide username registration but retain username sign-in', async function ({page}) {
        await page.route('/auth/status', function (route) {
            return route.fulfill({
                json: {
                    error: null, authenticated: false, csrf_token: 'csrf',
                    flows: {password: {
                        allow_username: true, allow_email: true,
                        allow_username_sign_up: false, min_password_length: 8,
                    }},
                },
            });
        });
        await page.goto('/auth/sign-up');
        await expect(page.getByTestId('signup-email-field')).toBeVisible();
        await expect(page.getByTestId('signup-username-field')).toBeHidden();
        await expect(page.locator('button[data-signup-mode="username"]')).toBeHidden();
        await expect(page.locator('button[data-signup-mode="email-username"]')).toBeHidden();
        await page.goto('/auth/sign-in');
        await expect(page.locator('#si-user-label')).toHaveText('Username or email');
    });

    test('sign-up is withdrawn when no flow can create an account', async function ({page}) {
        // Username-only password sign-in under email access rules: username
        // registration is barred, email registration is off, no OAuth. The
        // sign-up card would render empty, so it must not be offered at all.
        await page.route('/auth/status', function (route) {
            return route.fulfill({
                json: {
                    error: null, authenticated: false, csrf_token: 'csrf',
                    flows: {password: {
                        allow_username: true, allow_email: false,
                        allow_username_sign_up: false, min_password_length: 8,
                    }},
                },
            });
        });
        await page.goto('/auth/sign-up');
        await expect(page.getByTestId('signup-view')).toBeHidden();
        await expect(page.getByTestId('signin-form')).toBeVisible();
        await expect(page.getByRole('link', {name: 'Create one'})).toBeHidden();
        await expect(page.locator('#si-user-label')).toHaveText('Username');
    });

    test('sign-up survives when only oauth can create an account', async function ({page}) {
        await page.route('/auth/status', function (route) {
            return route.fulfill({
                json: {
                    error: null, authenticated: false, csrf_token: 'csrf',
                    flows: {
                        google: {},
                        password: {
                            allow_username: true, allow_email: false,
                            allow_username_sign_up: false, min_password_length: 8,
                        },
                    },
                },
            });
        });
        await page.goto('/auth/sign-up');
        await expect(page.getByTestId('signup-view')).toBeVisible();
        await expect(page.getByTestId('signup-google')).toBeVisible();
        await expect(page.getByTestId('signup-email-field')).toBeHidden();
        await expect(page.getByTestId('signup-username-field')).toBeHidden();
    });

    test('unauthenticated user hitting profile is sent to sign-in', async function ({page}) {
        await page.goto('/auth/profile');

        await expect(page).toHaveURL(urlmod('http://localhost:3000/auth/sign-in', {return: '/auth/profile'}));
        await expect(page.getByTestId('signin-view')).toBeVisible();
    });

    test('unauthenticated user hitting sessions is sent to sign-in', async function ({page}) {
        await page.goto('/auth/sessions');

        await expect(page).toHaveURL(urlmod('http://localhost:3000/auth/sign-in', {return: '/auth/sessions'}));
        await expect(page.getByTestId('signin-view')).toBeVisible();
    });

    test('unauthenticated user hitting sign-out is sent to sign-in', async function ({page}) {
        await page.goto('/auth/sign-out');

        await expect(page).toHaveURL(urlmod('http://localhost:3000/auth/sign-in', {return: '/auth/sign-out'}));
        await expect(page.getByTestId('signin-view')).toBeVisible();
    });

    test('failed sign-in stays on sign-in and shows an error', async function ({page, request}) {
        const {username} = await sign_up_apart(request);
        await page.goto('/auth/sign-in');

        await expect(page.getByTestId('signin-view')).toBeVisible();
        await expect(page.getByTestId('signin-csrf')).toHaveValue(/.+/);

        await page.getByTestId('signin-username').fill(username);
        await page.getByTestId('signin-password').fill('wrong-password');
        await page.getByTestId('signin-submit').click();

        await expect(page).toHaveURL('http://localhost:3000/auth/sign-in');
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await expect(page.getByTestId('signin-error')).toBeVisible();
        await expect(page.getByTestId('signin-error')).toContainText('Invalid username or password');
    });

    test('magic-link request reaches sent view', async function ({page, browserName}) {
        await page.goto('/auth/magic-link');

        await expect(page.getByTestId('magic-request-view')).toBeVisible();
        await page.getByTestId('magic-request-email').fill(`playwright-magic-${browserName}-${Date.now()}@authwall.test`);
        await page.getByTestId('magic-request-submit').click();

        await expect(page).toHaveURL('http://localhost:3000/auth/magic-link/sent');
        await expect(page.getByTestId('magic-sent-view')).toBeVisible();
    });

    test('compatibility: (chromium) MySQL 8.0 accessed over http://172.17.0.1:36060', async function ({page, request}) {
        const {username} = await sign_up_apart(request);
        await page.goto('/auth/sign-in');

        await expect(page.getByTestId('signin-view')).toBeVisible();
        await expect(page.getByTestId('signin-csrf')).toHaveValue(/.+/);

        await page.getByTestId('signin-username').fill(username);
        await page.getByTestId('signin-password').fill('wrong-password');
        await page.getByTestId('signin-submit').click();

        await expect(page).toHaveURL('http://localhost:3000/auth/sign-in');
        await expect(page.getByTestId('signin-view')).toBeVisible();
        await expect(page.getByTestId('signin-error')).toBeVisible();
        await expect(page.getByTestId('signin-error')).toContainText('Invalid username or password');
    });

});

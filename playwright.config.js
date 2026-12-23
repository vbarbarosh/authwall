require('./tests/test_run_refused_in_production');
require('./tests/test_run_leaves_no_temp_files');

const crypto = require('crypto');
const os = require('os');
const path = require('path');
const {defineConfig, devices} = require('@playwright/test');

// No .env here: the server the run starts would get the database it names,
// and seed and sign up users in it (AW-105).

// A database file of the run's own, which its workers and its server
// inherit, gone when the run ends: one file kept for every run gathered
// their rows, and a test passed or failed by how many runs came before
// (AW-150). An exported AUTHWALL_DB names one of its own.
if (!process.env.AUTHWALL_DB) {
    const file = path.join(os.tmpdir(), `authwall-e2e-${process.pid}.sqlite3`);
    process.env.AUTHWALL_DB = `sqlite://${file}`;
}

// The run's own secret, which its workers inherit too: a spec that runs an
// Authwall of its own loads the configuration, which makes a secret in data/
// where none is given.
process.env.AUTHWALL_SECRET ??= crypto.randomBytes(32).toString('hex');

// see https://playwright.dev/docs/test-configuration
module.exports = defineConfig({
    testDir: './tests/playwright',

    // Run tests in files in parallel
    fullyParallel: true,

    // Fail the build on CI if you accidentally left test.only in the source code
    forbidOnly: !!process.env.CI,

    // Retry on CI only
    retries: process.env.CI ? 2 : 0,

    // Two at a time on CI, whose machine has four cores: one at a time took a
    // job up to 49 of the 60 minutes it has (.github/workflows/node.js.yml).
    workers: process.env.CI ? 2 : undefined,

    // Reporter to use. See https://playwright.dev/docs/test-reporters
    // On GitHub a run's page names each test that failed, too: the log and
    // the report open for those signed in alone.
    reporter: process.env.GITHUB_ACTIONS ? [['html'], ['github']] : 'html',

    // Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions
    use: {
        // Base URL to use in actions like `await page.goto('')`
        baseURL: 'http://localhost:3000',

        // Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer
        trace: 'on-first-retry',

        // The pages stand still, as for a person who asked for less motion:
        // a view slides in for 240 ms, and WebKit moves it on between two
        // boxes one script reads. In one run of 70 a row lay over the next.
        reducedMotion: 'reduce',
    },

    // Configure projects for major browsers
    projects: [
        {
            name: 'chromium',
            use: {...devices['Desktop Chrome']},
        },

        {
            name: 'firefox',
            use: {...devices['Desktop Firefox']},
        },

        {
            name: 'webkit',
            use: {...devices['Desktop Safari']},
        },

        // Test against mobile viewports
        // {
        //   name: 'Mobile Chrome',
        //   use: { ...devices['Pixel 5'] },
        // },
        // {
        //   name: 'Mobile Safari',
        //   use: { ...devices['iPhone 12'] },
        // },

        // Test against branded browsers
        // {
        //   name: 'Microsoft Edge',
        //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
        // },
        // {
        //   name: 'Google Chrome',
        //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
        // },
    ],

    // Run your local dev server before starting the tests
    webServer: [{
        command: 'node tests/playwright/start_server.js',
        url: 'http://127.0.0.1:3000',
        // Port 3000 is also the app's own: a server found there may run on
        // the app's database, so the run starts its own or stops.
        reuseExistingServer: false,
        // A stop the server answers, so start_server.js removes the run's
        // folder for photos: the app's own stop ends within 10 seconds
        // (express_run); past 15 the server is killed.
        gracefulShutdown: {signal: 'SIGTERM', timeout: 15000},
        stdout: 'pipe',
        stderr: 'pipe',
        env: {
            PORT: '3000',
            LISTEN: '127.0.0.1',
            AUTHWALL_LOGGER: 'daily',
            // Never data/db.sqlite3: an e2e run seeds and signs up users.
            AUTHWALL_DB: process.env.AUTHWALL_DB,
            AUTHWALL_PUBLIC_URL: 'http://localhost:3000',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:0',
            AUTHWALL_WEBSOCKETS: 'on',
            AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'false',
            AUTHWALL_SENTRY_DSN: '',
            AUTHWALL_SECRET: process.env.AUTHWALL_SECRET,
            AUTHWALL_RATE_LIMITING: '0',
            AUTHWALL_MAILER: 'fake',
            AUTHWALL_FLOWS: 'username,email,magic_link_and_code,google,github,discord',
            AUTHWALL_SEED: 'foo:foo',
            // A page of the app open to guests: a sign-out comes back to it.
            AUTHWALL_OPTIONAL_AUTH_PATHS: '/landing',
            AUTHWALL_GOOGLE_CLIENT_ID: 'playwright_google_client_id',
            AUTHWALL_GOOGLE_CLIENT_SECRET: 'playwright_google_client_secret',
            AUTHWALL_GOOGLE_REDIRECT_URL: 'http://localhost:3000/auth/google/callback',
            AUTHWALL_GITHUB_CLIENT_ID: 'playwright_github_client_id',
            AUTHWALL_GITHUB_CLIENT_SECRET: 'playwright_github_client_secret',
            AUTHWALL_GITHUB_REDIRECT_URL: 'http://localhost:3000/auth/github/callback',
            AUTHWALL_DISCORD_CLIENT_ID: 'playwright_discord_client_id',
            AUTHWALL_DISCORD_CLIENT_SECRET: 'playwright_discord_client_secret',
            AUTHWALL_DISCORD_REDIRECT_URL: 'http://localhost:3000/auth/discord/callback',
        },
    }, {
        // Built docs for the docs-*.spec.js files: one build, served statically.
        command: 'node tests/playwright/start_docs_server.js',
        url: 'http://127.0.0.1:3100/index.html',
        reuseExistingServer: !process.env.CI,
        stdout: 'pipe',
        stderr: 'pipe',
        env: {DOCS_PORT: '3100'},
    }, {
        // The app once more, on the same database, as a mailer and the email
        // flow make it by default: a confirmed address is required, and an
        // account without one is held at the verify step.
        command: 'node tests/playwright/start_server.js',
        url: 'http://127.0.0.1:3200',
        reuseExistingServer: false,
        gracefulShutdown: {signal: 'SIGTERM', timeout: 15000},
        stdout: 'pipe',
        stderr: 'pipe',
        env: {
            PORT: '3200',
            LISTEN: '127.0.0.1',
            AUTHWALL_LOGGER: 'daily',
            AUTHWALL_DB: process.env.AUTHWALL_DB,
            AUTHWALL_PUBLIC_URL: 'http://localhost:3200',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:0',
            AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true',
            AUTHWALL_SENTRY_DSN: '',
            AUTHWALL_SECRET: require('crypto').randomBytes(32).toString('hex'),
            AUTHWALL_RATE_LIMITING: '0',
            AUTHWALL_MAILER: 'fake',
            AUTHWALL_FLOWS: 'username,email',
        },
    }],
});

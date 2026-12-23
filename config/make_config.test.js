const assert = require('assert');
const fs = require('fs');
const make_config = require('./make_config');
const os = require('os');
const path = require('path');

describe('make_config', function () {

    it('builds config from an env-like input object', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_PUBLIC_URL: 'https://notes.example.com',
            AUTHWALL_PUBLIC_PATHS: '/favicon.ico,/lib/*;/designs/*\n/robots.txt',
            AUTHWALL_OPTIONAL_AUTH_PATHS: '/,/landing/*;/home',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            AUTHWALL_UPSTREAM_MODE: 'proxy',
            AUTHWALL_SET_HEADERS: 'X-Team=notes;X-Empty=',
            AUTHWALL_UNSET_HEADERS: 'X-Forwarded-User',
            AUTHWALL_COOKIE_SAMESITE: 'lax',
            AUTHWALL_FLOWS: 'username',
        });

        assert.partialDeepStrictEqual(config, {
            public_url: 'https://notes.example.com',
            public_paths: ['/favicon.ico', '/lib/*', '/designs/*', '/robots.txt'],
            optional_auth_paths: ['/', '/landing/*', '/home'],
            sentry: {
                enabled: false,
            },
            cookie: {
                secure: true,
                same_site: 'lax',
            },
            upstream: {
                set_headers: [
                    {name: 'X-Team', value: 'notes'},
                    {name: 'X-Empty', value: ''},
                ],
                unset_headers: [
                    'X-Forwarded-User',
                ],
            },
            personal_access_tokens: {
                enabled: false,
            },
            flows: {
                password: {
                    enabled: true,
                    allow_username: true,
                    allow_email: false,
                },
                google: {
                    enabled: false,
                },
                github: {
                    enabled: false,
                },
                microsoft: {
                    enabled: false,
                },
                facebook: {
                    enabled: false,
                },
                twitter: {
                    enabled: false,
                },
                discord: {
                    enabled: false,
                },
            },
        });
        assert.strictEqual(config.upstream.set_headers.length, 2);
        assert.strictEqual(config.upstream.unset_headers.length, 1);
    });

    it('configures personal access tokens as disabled by default', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
        });

        assert.deepStrictEqual(config.personal_access_tokens, {
            enabled: false,
        });
    });

    it('enables personal access tokens with AUTHWALL_PERSONAL_ACCESS_TOKENS', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            AUTHWALL_PERSONAL_ACCESS_TOKENS: 'on',
        });

        assert.deepStrictEqual(config.personal_access_tokens, {
            enabled: true,
        });
    });

    it('configures websockets as disabled by default', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
        });

        assert.deepStrictEqual(config.websockets, {
            enabled: false,
            recheck_seconds: 30,
        });
    });

    it('enables websockets with AUTHWALL_WEBSOCKETS', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            AUTHWALL_WEBSOCKETS: 'on',
        });

        assert.deepStrictEqual(config.websockets, {
            enabled: true,
            recheck_seconds: 30,
        });
    });

    it('keeps ended records a day and the history a year by default (M-10)', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
        });

        assert.deepStrictEqual(config.retention, {
            ended_days: 1,
            history_days: 365,
        });
    });

    it('takes the seed users from AUTHWALL_SEED_FILE', function () {
        const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'seed-file-')), 'users.csv');
        fs.writeFileSync(file, 'username,emails,password_hash\nalice,alice@myapp.test,\n');
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            AUTHWALL_SEED_FILE: file,
        });

        assert.deepStrictEqual(config.seed_users, [{username: 'alice', password_hash: undefined, display_name: undefined, email: ['alice@myapp.test']}]);
    });

    it('refuses AUTHWALL_SEED and AUTHWALL_SEED_FILE together', function () {
        assert.throws(() => make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            AUTHWALL_SEED: 'alice:alice-pass-1',
            AUTHWALL_SEED_FILE: '/nonexistent/users.csv',
        }), /AUTHWALL_SEED and AUTHWALL_SEED_FILE are both set/);
    });

    it('configures Sentry when AUTHWALL_SENTRY_DSN is set', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            AUTHWALL_SENTRY_DSN: 'https://public@example.com/1',
            AUTHWALL_SENTRY_ENVIRONMENT: 'production',
            AUTHWALL_SENTRY_TRACES_SAMPLE_RATE: '0.25',
        });

        assert.partialDeepStrictEqual(config, {
            sentry: {
                enabled: true,
                dsn: 'https://public@example.com/1',
                environment: 'production',
                traces_sample_rate: 0.25,
            },
        });
    });

    it('does not leak resolved settings across calls', function () {
        const config1 = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_PUBLIC_URL: 'https://first.example.com',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
        });
        const config2 = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_PUBLIC_URL: 'http://second.example.com',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
        });

        assert.partialDeepStrictEqual(config1, {
            public_url: 'https://first.example.com',
            cookie: {
                secure: true,
            },
        });
        assert.partialDeepStrictEqual(config2, {
            public_url: 'http://second.example.com',
            cookie: {
                secure: false,
            },
        });
    });

    it('normalizes access email allowlists the same way as login emails', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            AUTHWALL_MAILER: 'fake',
            AUTHWALL_ALLOWED_EMAILS: 'jonny.small@gmail.com',
        });

        assert.deepStrictEqual(config.access.allowed_emails, ['jonnysmall@gmail.com']);
    });

    it('auto-enables email verification when email flow is enabled', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            AUTHWALL_MAILER: 'fake',
            AUTHWALL_FLOWS: 'username,email',
        });

        assert.strictEqual(config.confirm_email.required, true);
    });

    it('configures email confirmation mode like magic link mode', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            AUTHWALL_MAILER: 'fake',
            AUTHWALL_CONFIRM_EMAIL: 'code',
        });

        assert.partialDeepStrictEqual(config.confirm_email, {
            enabled: true,
            mode: 'code',
            expires_minutes: 15,
            code_length: 6,
            max_attempts: 5,
            resend_cooldown_seconds: 60,
        });
    });

    it('rejects explicit email confirmation mode without a configured mailer', function () {
        assert.throws(
            () => make_config({
                AUTHWALL_SECRET: '12345678901234567890123456789012',
                AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
                AUTHWALL_CONFIRM_EMAIL: 'code',
            }),
            /AUTHWALL_CONFIRM_EMAIL=code requires a configured mailer/
        );
    });

    describe('a mail server of its own', function () {

        const base = {AUTHWALL_SECRET: '12345678901234567890123456789012', AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080'};
        const smtp = {AUTHWALL_SMTP_URL: 'smtps://olga:hunter2@mail.myapp.test', AUTHWALL_SMTP_FROM: 'Notes <noreply@myapp.test>'};
        const ses = {AUTHWALL_SES_KEY: 'key', AUTHWALL_SES_SECRET: 'secret', AUTHWALL_SES_FROM: 'noreply@myapp.test'};

        it('mails through it when both its settings are there', function () {
            for (const provider of ['auto', '', 'smtp', ' SMTP ']) {
                const {mailer} = make_config({...base, ...smtp, AUTHWALL_MAILER: provider});
                assert.strictEqual(mailer.enabled, true, provider);
                assert.strictEqual(mailer.provider, 'smtp', provider);
                assert.deepStrictEqual(mailer.smtp, {url: smtp.AUTHWALL_SMTP_URL, from: smtp.AUTHWALL_SMTP_FROM});
            }
        });

        it('takes it last by itself, after Amazon SES', function () {
            assert.strictEqual(make_config({...base, ...smtp, ...ses}).mailer.provider, 'ses');
            assert.strictEqual(make_config({...base, ...smtp, ...ses, AUTHWALL_MAILER: 'smtp'}).mailer.provider, 'smtp');
        });

        it('mails nothing by itself with one of the two missing or blank', function () {
            assert.strictEqual(make_config({...base, AUTHWALL_SMTP_FROM: smtp.AUTHWALL_SMTP_FROM}).mailer.enabled, false);
            assert.strictEqual(make_config({...base, ...smtp, AUTHWALL_SMTP_URL: ''}).mailer.enabled, false);
            assert.strictEqual(make_config({...base, ...smtp, AUTHWALL_SMTP_FROM: ''}).mailer.enabled, false);
        });

        it('refuses AUTHWALL_MAILER=smtp with one of the two missing', function () {
            const message = /mailer\.provider=smtp requires mailer\.smtp\.url and mailer\.smtp\.from \(AUTHWALL_SMTP_URL and AUTHWALL_SMTP_FROM\)/;
            assert.throws(() => make_config({...base, ...smtp, AUTHWALL_MAILER: 'smtp', AUTHWALL_SMTP_URL: ''}), message);
            assert.throws(() => make_config({...base, ...smtp, AUTHWALL_MAILER: 'smtp', AUTHWALL_SMTP_FROM: ''}), message);
        });

        // A setting that cannot be read is told whichever mailer is used, as
        // with every other one.
        it('refuses an address and a sender it cannot read, and shows no password', function () {
            for (const provider of ['smtp', 'auto', 'fake']) {
                assert.throws(() => make_config({...base, ...smtp, AUTHWALL_MAILER: provider, AUTHWALL_SMTP_URL: 'smtps://olga:#hunter2@mail.myapp.test'}), function (error) {
                    assert.match(error.message, /AUTHWALL_SMTP_URL is not an address Authwall can read/);
                    assert.doesNotMatch(error.stack, /olga|hunter2/);
                    return true;
                });
                assert.throws(() => make_config({...base, ...smtp, AUTHWALL_MAILER: provider, AUTHWALL_SMTP_FROM: 'Notes'}), /AUTHWALL_SMTP_FROM must be one address/);
            }
        });
    });

    it('auto-disables email verification when email flow is disabled', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            AUTHWALL_FLOWS: 'username',
        });

        assert.strictEqual(config.confirm_email.required, false);
    });

    it('allows explicit email verification disable with email flow enabled', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            AUTHWALL_MAILER: 'fake',
            AUTHWALL_FLOWS: 'username,email',
            AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'false',
        });

        assert.strictEqual(config.confirm_email.required, false);
    });

    it('rejects explicit email verification enable without email flow', function () {
        assert.throws(
            () => make_config({
                AUTHWALL_SECRET: '12345678901234567890123456789012',
                AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
                AUTHWALL_FLOWS: 'username',
                AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true',
            }),
            /AUTHWALL_CONFIRM_EMAIL_REQUIRED requires the email flow or Facebook to be enabled/
        );
    });

    it('rejects invalid access-list emails instead of silently dropping them', function () {
        assert.throws(run, /AUTHWALL_ALLOWED_EMAILS contains invalid email/);
        function run() {
            make_config({
                AUTHWALL_SECRET: '12345678901234567890123456789012',
                AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
                AUTHWALL_ALLOWED_EMAILS: 'jonny.small@gmail.com;',
            });
        }
    });

    it('rejects unrecognized AUTHWALL env vars', function () {
        assert.throws(
            () => make_config({
                AUTHWALL_SECRET: '12345678901234567890123456789012',
                AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
                AUTHWALL_UPSTRAEM_URL: 'http://typo.test',
            }),
            /Unrecognized AUTHWALL env var\(s\): AUTHWALL_UPSTRAEM_URL/
        );
    });

    // AW-126: dropped with a warning, a half set-up provider left the
    // password form and its sign-up to take its place.
    it('refuses a provider with one or two of its three variables, naming the missing ones', function () {
        assert.throws(function () {
            make_config({
                AUTHWALL_SECRET: '12345678901234567890123456789012',
                AUTHWALL_GOOGLE_CLIENT_ID: 'id',
                AUTHWALL_GOOGLE_REDIRECT_URL: 'https://myapp.test/auth/google/callback',
            });
        }, /Google sign-in is half set up: AUTHWALL_GOOGLE_CLIENT_SECRET is missing/);
        assert.throws(function () {
            make_config({
                AUTHWALL_SECRET: '12345678901234567890123456789012',
                AUTHWALL_TWITTER_CLIENT_SECRET: 'secret',
            });
        }, /X sign-in is half set up: AUTHWALL_TWITTER_CLIENT_ID and AUTHWALL_TWITTER_REDIRECT_URL are missing/);
    });

    it('leaves a provider off with none of its variables, and on with all three', function () {
        const off = make_config({AUTHWALL_SECRET: '12345678901234567890123456789012'});
        assert.strictEqual(off.flows.google.enabled, false);

        const on = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_GOOGLE_CLIENT_ID: 'id',
            AUTHWALL_GOOGLE_CLIENT_SECRET: 'secret',
            AUTHWALL_GOOGLE_REDIRECT_URL: 'https://myapp.test/auth/google/callback',
        });
        assert.strictEqual(on.flows.google.enabled, true);
        assert.strictEqual(on.flows.password.enabled, false);
    });

    it('allows unrelated env vars', function () {
        const config = make_config({
            AUTHWALL_SECRET: '12345678901234567890123456789012',
            AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
            NODE_ENV: 'test',
            PATH: '/bin',
        });

        assert.strictEqual(config.upstream.url, 'http://127.0.0.1:8080');
    });

});

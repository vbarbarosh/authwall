const assert = require('assert');
const make_config = require('../../../config/make_config');
const render_config_summary = require('./render_config_summary');

describe('render_config_summary', function () {

    it('formats a resolved config summary without leaking secrets', function () {
        const lines = render_config_summary({
            sign_up: {enabled: false},
            listen: '0.0.0.0',
            port: 3000,
            public_url: 'https://authwall.test',
            logger: 'stdout',
            upstream: {
                url: 'http://app:8080',
                mode: 'proxy',
                set_headers: [{name: 'Authorization', value: 'Bearer secret'}],
                unset_headers: ['X-Forwarded-User'],
            },
            public_paths: ['/favicon.ico', '/robots.txt', '/lib/*', '/designs/*'],
            optional_auth_paths: ['/', '/landing/*'],
            knexvars: {
                client: 'mysql2',
                connection: {
                    uri: 'mysql://authwall:db-secret@mysql/authwall',
                    charset: 'utf8mb4',
                    timezone: 'Z',
                },
                custom: {
                    name: 'mysql',
                    label: 'MySQL',
                },
            },
            cookie: {
                domain: null,
                path: '/',
                secure: true,
                same_site: 'none',
                max_age_days: 30,
            },
            retention: {
                ended_days: 1,
                history_days: 0,
            },
            sentry: {
                enabled: true,
                dsn: 'https://public@example.com/1',
                environment: 'production',
                traces_sample_rate: 0.25,
            },
            personal_access_tokens: {
                enabled: true,
            },
            websockets: {
                enabled: true,
            },
            flows: {
                password: {
                    enabled: true,
                    allow_username: true,
                    allow_email: false,
                    min_password_length: 8,
                },
                magic_link: {
                    enabled: false,
                    mode: 'link_and_code',
                },
                google: {
                    enabled: true,
                    client_id: 'google-client',
                    client_secret: 'google-secret',
                    redirect_url: 'https://authwall.test/auth/google/callback',
                },
                github: {
                    enabled: false,
                    client_id: null,
                    client_secret: null,
                    redirect_url: null,
                },
                microsoft: {
                    enabled: true,
                    client_id: 'microsoft-client',
                    client_secret: 'microsoft-secret',
                    redirect_url: 'https://authwall.test/auth/microsoft/callback',
                },
                facebook: {
                    enabled: true,
                    client_id: 'facebook-client',
                    client_secret: 'facebook-secret',
                    redirect_url: 'https://authwall.test/auth/facebook/callback',
                },
                twitter: {
                    enabled: true,
                    client_id: 'twitter-client',
                    client_secret: 'twitter-secret',
                    redirect_url: 'https://authwall.test/auth/twitter/callback',
                },
                discord: {
                    enabled: true,
                    client_id: 'discord-client',
                    client_secret: 'discord-secret',
                    redirect_url: 'https://authwall.test/auth/discord/callback',
                },
            },
            mailer: {
                enabled: true,
                provider: 'resend',
                resend: {
                    key: 'resend-secret',
                    from: 'Authwall <noreply@authwall.test>',
                },
                mailjet: {
                    key: null,
                    secret: null,
                    from: null,
                },
                ses: {
                    region: 'us-east-1',
                    key: null,
                    secret: null,
                    session_token: null,
                    from: null,
                },
            },
            access: {
                allowed_emails: ['admin@authwall.test'],
                denied_emails: [],
                allowed_domains: ['authwall.test'],
                denied_domains: [],
            },
            seed_users: [{username: 'admin'}],
            logs_dir: '/app/data/logs',
            uploads_dir: '/app/data/uploads',
            pages: {
                sign_in: '/auth/sign-in',
            },
        });
        const text = lines.join('\n');

        assert.match(text, /⚙️ Config summary/);
        assert.match(text, /🌐 Server: https:\/\/authwall.test → 0.0.0.0:3000/);
        assert.match(text, /🧭 Upstream: proxy → http:\/\/app:8080\/ \(set Authorization; unset X-Forwarded-User\)/);
        assert.match(text, /🗄️ Database: MySQL mysql:\/\/authwall:\*\*\*@mysql\/authwall/);
        assert.match(text, /🧯 Sentry: enabled environment=production traces=0.25/);
        assert.match(text, /🔑 Personal access tokens: enabled/);
        assert.match(text, /🔌 WebSockets: enabled/);
        assert.match(text, /👤 Sign-up: disabled/);
        assert.match(text, /🧹 Retention: ended records 1 day, history and day logs kept forever/);
        assert.match(text, /🔐 Sign-in:/);
        assert.match(text, / - password: username, min 8/);
        assert.match(text, / - Google OAuth: https:\/\/authwall.test\/auth\/google\/callback/);
        assert.match(text, / - Microsoft OAuth: https:\/\/authwall.test\/auth\/microsoft\/callback/);
        assert.match(text, / - Facebook OAuth: https:\/\/authwall.test\/auth\/facebook\/callback/);
        assert.match(text, / - X OAuth: https:\/\/authwall.test\/auth\/twitter\/callback/);
        assert.match(text, / - Discord OAuth: https:\/\/authwall.test\/auth\/discord\/callback/);
        assert.match(text, /📭 Mailer: Resend from Authwall <noreply@authwall.test>/);
        assert.match(text, /🪪 Access: only listed emails and listed domains can sign in/);
        assert.match(text, /  - allowed emails: admin@authwall.test/);
        assert.match(text, /  - allowed domains: authwall.test/);
        assert.match(text, /  - denied emails: none/);
        assert.match(text, /  - denied domains: none/);
        assert.match(text, /🚪 Public paths \(4\):\n\[config\]   - \/favicon.ico\n\[config\]   - \/robots.txt\n\[config\]   - \/lib\/\*\n\[config\]   - \/designs\/\*/);
        assert.match(text, /🌓 Optional auth paths \(2\):\n\[config\]   - \/\n\[config\]   - \/landing\/\*/);
        assert.match(text, /👤 Seed users:\n\[config]   - admin/);
        assert.match(text, /mysql:\/\/authwall:\*\*\*@mysql\/authwall/);
        assert.doesNotMatch(text, /Bearer secret/);
        assert.doesNotMatch(text, /db-secret/);
        assert.doesNotMatch(text, /resend-secret/);
        assert.doesNotMatch(text, /google-secret/);
        assert.doesNotMatch(text, /microsoft-secret/);
        assert.doesNotMatch(text, /facebook-secret/);
        assert.doesNotMatch(text, /twitter-secret/);
        assert.doesNotMatch(text, /public@example.com/);
    });

    for (const {url, server} of [
        {url: 'smtps://olga:hunter2@mail.myapp.test', server: 'mail.myapp.test:465 (TLS)'},
        {url: 'smtp://olga:hunter2@mail.myapp.test', server: 'mail.myapp.test:587 (STARTTLS)'},
        {url: 'smtp://mail:25?tls=off', server: 'mail:25 (no TLS)'},
        {url: 'smtp://[fd00::5]:25?tls=off', server: '[fd00::5]:25 (no TLS)'},
    ]) {
        it(`shows where the mail server ${url} is, and neither its user nor its password`, function () {
            const lines = render_config_summary(make_config({
                AUTHWALL_SECRET: '12345678901234567890123456789012',
                AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
                AUTHWALL_SMTP_URL: url,
                AUTHWALL_SMTP_FROM: 'Notes <noreply@myapp.test>',
            }));

            assert.ok(lines.includes(`[config] 📭 Mailer: SMTP ${server} from Notes <noreply@myapp.test>`), lines.join('\n'));
            assert.doesNotMatch(lines.join('\n'), /olga|hunter2/);
        });
    }

});

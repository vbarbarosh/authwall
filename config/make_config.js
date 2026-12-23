const canonical_path = require('../src/helpers/canonical_path');
const const_cookie = require('../src/helpers/const/const_cookie');
const const_email = require('../src/helpers/const/const_email');
const crypto = require('crypto');
const flow_names_from_flows = require('../src/helpers/flow_names_from_flows');
const fs = require('fs');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const is_domain_denied_by = require('../src/helpers/is_domain_denied_by');
const is_email_denied_by = require('../src/helpers/is_email_denied_by');
const is_unset = require('../src/helpers/strict/is_unset');
const knexfile = require('../knexfile');
const make = require('@vbarbarosh/type-helpers');
const net = require('net');
const normalize_email = require('../src/helpers/normalize/normalize_email');
const parse_authwall_seed = require('../src/helpers/parse/parse_authwall_seed');
const parse_authwall_seed_file = require('../src/helpers/parse/parse_authwall_seed_file');
const parse_domains = require('../src/helpers/parse_domains');
const parse_flows_setting = require('../src/helpers/parse/parse_flows_setting');
const parse_magic_link_setting = require('../src/helpers/parse/parse_magic_link_setting');
const parse_public_url = require('../src/helpers/parse/parse_public_url');
const parse_set_headers = require('../src/helpers/parse/parse_set_headers');
const parse_trust_proxy = require('../src/helpers/parse/parse_trust_proxy');
const parse_unset_headers = require('../src/helpers/parse/parse_unset_headers');
const resolve_yaml_vars = require('../src/helpers/resolve_yaml_vars');
const strict_bool = require('../src/helpers/strict/strict_bool');
const strict_cookie_domain = require('../src/helpers/strict/strict_cookie_domain');
const strict_cookie_name = require('../src/helpers/strict/strict_cookie_name');
const strict_enum = require('../src/helpers/strict/strict_enum');
const strict_float = require('../src/helpers/strict/strict_float');
const strict_http_url = require('../src/helpers/strict/strict_http_url');
const strict_int = require('../src/helpers/strict/strict_int');
const strict_link_url = require('../src/helpers/strict/strict_link_url');
const strict_port = require('../src/helpers/strict/strict_port');
const strict_rate_limiting = require('../src/helpers/strict/strict_rate_limiting');
const strict_retention_days = require('../src/helpers/strict/strict_retention_days');
const strict_sentry_dsn = require('../src/helpers/strict/strict_sentry_dsn');
const strict_smtp_from = require('../src/helpers/strict/strict_smtp_from');
const strict_smtp_url = require('../src/helpers/strict/strict_smtp_url');
const strict_str = require('../src/helpers/strict/strict_str');
const yaml = require('yaml');
const yaml_var_names = require('../src/helpers/yaml_var_names');

const data_dir = fs_path_resolve(__dirname, '../data');
const logs_dir = fs_path_resolve(__dirname, '../data/logs');
const uploads_dir = fs_path_resolve(__dirname, '../data/uploads');
const temp_uploads_dir = fs_path_resolve(__dirname, '../data/temp-uploads');
const secret_key_file = fs_path_resolve(__dirname, '../data/secret.key');
const emails_dir = fs_path_resolve(__dirname, '../design/emails');
const settings_file = fs_path_resolve(__dirname, 'settings.yaml');
const authwall_env_vars_file = fs_path_resolve(__dirname, 'authwall_env_vars.txt');

const known_authwall_env_names = load_authwall_env_names();
// The variables read below from the environment itself; every other one
// reaches the configuration through a ${NAME} of the settings file.
const env_names_read_here = ['AUTHWALL_DB', 'AUTHWALL_FLOWS', 'AUTHWALL_LOGGER', 'AUTHWALL_OPTIONAL_AUTH_PATHS', 'AUTHWALL_PUBLIC_PATHS', 'AUTHWALL_SECRET', 'AUTHWALL_TRUST_PROXY'];

// Every Docker recipe mounts a host folder at data/, and the image runs as
// its node user: a folder Docker made as root for a missing mount, or one of
// another user, stopped the start on a bare EACCES naming no fix. The data
// folder goes first, so a folder it holds is named only when it alone
// refuses.
make_writable_dir(data_dir, `The data folder ${data_dir}`);
for (const dir of [logs_dir, uploads_dir, temp_uploads_dir]) {
    make_writable_dir(dir, `The folder ${dir}`);
}

function make_config(input = {})
{
    const env = {...input};
    const settings_text = fs.readFileSync(settings_file, {encoding: 'utf8'});
    validate_authwall_env_names(env, settings_text);
    const settings_parsed = yaml.parse(settings_text);
    assert_env_read(env, settings_parsed);
    const secret = load_secret(env);
    const settings = resolve_yaml_vars(
        settings_parsed,
        env
    );
    const public_url_given = parse_public_url(settings.public_url);
    const public_url = public_url_given ?? 'http://127.0.0.1:3000';

    // One seed, two sources: the variable or the file, never both.
    if (settings.seed_users && settings.seed_file) {
        throw new Error('AUTHWALL_SEED and AUTHWALL_SEED_FILE are both set: the seed users come from one of them');
    }

    const config = {
        sign_up: make(settings.sign_up, {
            enabled: {type: 'bool', default: true, before: strict_bool('AUTHWALL_SIGN_UP')},
        }),
        seed_users: settings.seed_file ? parse_authwall_seed_file(settings.seed_file) : parse_authwall_seed(settings.seed_users),
        public_url,
        public_paths: parse_paths(env, settings, 'AUTHWALL_PUBLIC_PATHS', 'public_paths'),
        optional_auth_paths: parse_paths(env, settings, 'AUTHWALL_OPTIONAL_AUTH_PATHS', 'optional_auth_paths'),

        upstream: make(settings.upstream, {
            url: {type: 'str', default: 'http://127.0.0.1:8080', before: strict_http_url('AUTHWALL_UPSTREAM_URL', 'http://127.0.0.1:8080')},
            mode: {type: 'enum', options: ['direct', 'proxy'], before: strict_enum('AUTHWALL_UPSTREAM_MODE', ['direct', 'proxy'])},
            set_headers: {type: 'any', default: []},
            unset_headers: {type: 'any', default: []},
        }),

        emails: {
            [const_email.welcome]: `${emails_dir}/welcome.txt`,
            [const_email.welcome_and_confirm_email]: `${emails_dir}/welcome-and-confirm-email.txt`,
            [const_email.welcome_and_confirm_email_without_code]: `${emails_dir}/welcome-and-confirm-email-without-code.txt`,
            [const_email.welcome_and_confirm_email_without_link]: `${emails_dir}/welcome-and-confirm-email-without-link.txt`,

            [const_email.magic_link]: `${emails_dir}/magic-link.txt`,
            [const_email.magic_link_without_code]: `${emails_dir}/magic-link-without-code.txt`,
            [const_email.magic_link_without_link]: `${emails_dir}/magic-link-without-link.txt`,
            [const_email.password_reset]: `${emails_dir}/password-reset.txt`,
            [const_email.confirm_code]: `${emails_dir}/confirm-code.txt`,

            [const_email.confirm_email]: `${emails_dir}/confirm-email.txt`,
            [const_email.confirm_email_without_code]: `${emails_dir}/confirm-email-without-code.txt`,
            [const_email.confirm_email_without_link]: `${emails_dir}/confirm-email-without-link.txt`,
            [const_email.email_change_requested]: `${emails_dir}/email-change-request.txt`,
            [const_email.email_change_approve]: `${emails_dir}/email-change-approve.txt`,
            [const_email.email_changed]: `${emails_dir}/email-changed.txt`,

            [const_email.new_sign_in]: `${emails_dir}/new-sign-in.txt`,
            [const_email.new_sign_in_from_new_browser]: `${emails_dir}/new-sign-in-from-new-browser.txt`,
            [const_email.google_connected]: `${emails_dir}/google-connected.txt`,
            [const_email.google_disconnected]: `${emails_dir}/google-disconnected.txt`,
            [const_email.github_connected]: `${emails_dir}/github-connected.txt`,
            [const_email.github_disconnected]: `${emails_dir}/github-disconnected.txt`,
            [const_email.microsoft_connected]: `${emails_dir}/microsoft-connected.txt`,
            [const_email.microsoft_disconnected]: `${emails_dir}/microsoft-disconnected.txt`,
            [const_email.facebook_connected]: `${emails_dir}/facebook-connected.txt`,
            [const_email.facebook_disconnected]: `${emails_dir}/facebook-disconnected.txt`,
            [const_email.twitter_connected]: `${emails_dir}/twitter-connected.txt`,
            [const_email.twitter_disconnected]: `${emails_dir}/twitter-disconnected.txt`,
            [const_email.discord_connected]: `${emails_dir}/discord-connected.txt`,
            [const_email.discord_disconnected]: `${emails_dir}/discord-disconnected.txt`,
            [const_email.password_changed_from_profile]: `${emails_dir}/password-changed-from-profile.txt`,
            [const_email.password_changed_via_reset_link]: `${emails_dir}/password-changed-via-reset-link.txt`,
            [const_email.personal_access_token_created]: `${emails_dir}/personal-access-token-created.txt`,
            [const_email.email_removed]: `${emails_dir}/email-removed.txt`,
            [const_email.account_removed]: `${emails_dir}/account-removed.txt`,
        },

        pages: {
            sign_in: '/auth/sign-in',
            sign_up: '/auth/sign-up',
            email_verify_request: '/auth/email-verify',
            email_verify_confirm: '/auth/email-verify/confirm',
            email_verify_notice: '/auth/email-verify/sent',
            email_verify_success: '/auth/email-verify/success',
            email_change_request: '/auth/email-change/request',
            email_change_approve: '/auth/email-change/approve',
            email_change_confirm: '/auth/email-change/confirm',
            email_change_notice: '/auth/email-change/sent',
            email_change_approval_notice: '/auth/email-change/approve/sent',
            email_change_success: '/auth/email-change/success',
            password_reset_request: '/auth/password-reset',
            password_reset_confirm: '/auth/password-reset/confirm',
            password_reset_notice: '/auth/password-reset/sent',
            magic_link_request: '/auth/magic-link',
            magic_link_confirm: '/auth/magic-link/confirm',
            magic_link_notice: '/auth/magic-link/sent',
            profile: '/auth/profile',
            confirm: '/auth/confirm',
            sessions: '/auth/sessions',
            personal_access_tokens: '/auth/personal-access-tokens',
            sign_out: '/auth/sign-out',
        },

        access: {
            denied_emails: parse_access_emails(settings.access.denied_emails, 'AUTHWALL_DENIED_EMAILS'),
            allowed_emails: parse_access_emails(settings.access.allowed_emails, 'AUTHWALL_ALLOWED_EMAILS'),
            denied_domains: parse_access_domains(settings.access.denied_domains, 'AUTHWALL_DENIED_DOMAINS'),
            allowed_domains: parse_access_domains(settings.access.allowed_domains, 'AUTHWALL_ALLOWED_DOMAINS'),
        },

        confirm_email: make(settings.confirm_email, {
            required: {type: 'bool', default: null, nullable: true, before: strict_bool('AUTHWALL_CONFIRM_EMAIL_REQUIRED')},
            mode: {type: 'str', default: 'auto', before: strict_str},
            expires_minutes: {type: 'int', min: 1, default: 15},
            code_length: {type: 'int', min: 4, max: 32, default: 6},
            max_attempts: {type: 'int', min: 1, default: 5},
            resend_cooldown_seconds: {type: 'int', min: 0, default: 60},
        }),

        logger: make(env.AUTHWALL_LOGGER, {type: 'enum', options: ['daily', 'stdout'], before: strict_enum('AUTHWALL_LOGGER', ['daily', 'stdout'])}),
        logs_dir,
        uploads_dir,
        temp_uploads_dir,

        sentry: make(settings.sentry, {
            dsn: {type: 'str', nullable: true, before: strict_sentry_dsn('AUTHWALL_SENTRY_DSN')},
            environment: {type: 'str', nullable: true},
            traces_sample_rate: {type: 'float', min: 0, max: 1, nullable: true, before: strict_float('AUTHWALL_SENTRY_TRACES_SAMPLE_RATE', {min: 0, max: 1})},
        }),

        rate_limiting: make(settings.rate_limiting, {
            enabled: {type: 'bool', default: true, before: strict_rate_limiting('AUTHWALL_RATE_LIMITING')},
        }),

        personal_access_tokens: make(settings.personal_access_tokens, {
            enabled: {type: 'bool', default: false, before: strict_bool('AUTHWALL_PERSONAL_ACCESS_TOKENS')},
        }),

        websockets: make(settings.websockets, {
            enabled: {type: 'bool', default: false, before: strict_bool('AUTHWALL_WEBSOCKETS')},
            // How often open WebSockets are checked against revocations made elsewhere.
            recheck_seconds: {type: 'int', min: 1, default: 30},
        }),

        // An empty LISTEN is the default, as every other variable's is: it
        // kept the empty value, and Node bound it to every interface.
        listen: is_unset(env.LISTEN) ? '127.0.0.1' : env.LISTEN,
        port: strict_port('PORT', env.PORT) ?? 3000,
        trust_proxy: parse_trust_proxy(env.AUTHWALL_TRUST_PROXY),
        secrets: {
            // The session secret is HKDF-derived from the root secret. There is
            // no derived CSRF secret: CSRF tokens are random per-session values
            // (see req.session.csrf_token), so they need no app-wide key.
            express_session: secret_hkdf(secret, 'express_session'),

            // Keys the hash the database keeps of a mail server's address,
            // whose password may be one a person made up (accepted_key_hash).
            accepted_keys: secret_hkdf(secret, 'accepted_keys'),
        },

        knexvars: get_knexvars(env),
        // The test suites' harnesses set it, in-process, to start the app on
        // their own database (assert_database_not_for_tests); no variable
        // or setting does.
        test_database_allowed: false,
        // The e2e harness turns it off, in-process: the keys of its run are
        // made up, and no service is asked about them.
        service_keys_checked: true,
        bcrypt_rounds: make(settings.bcrypt_rounds, {type: 'int', min: 4, max: 31, default: 12, before: strict_int('AUTHWALL_BCRYPT_ROUNDS', {min: 4, max: 31})}),

        cookie: make(settings.cookie, {
            name: {type: 'str', default: const_cookie.session, before: strict_cookie_name('AUTHWALL_COOKIE_NAME')},
            domain: {type: 'str', before: strict_cookie_domain('AUTHWALL_COOKIE_DOMAIN'), after: v => v || undefined},
            path: {type: 'str', after: v => v.startsWith('/') ? v : '/'},
            same_site: {type: 'enum', options: ['lax', 'strict', 'none'], before: strict_enum('AUTHWALL_COOKIE_SAMESITE', ['lax', 'strict', 'none'])},
            secure: {type: 'bool', default: public_url.startsWith('https://'), before: strict_bool('AUTHWALL_COOKIE_SECURE')},
            max_age_days: {type: 'int', min: 1, max: 365, default: 30},
        }),

        // How long records are kept, in days; 0 keeps them forever (M-10).
        retention: make(settings.retention, {
            ended_days: {type: 'int', min: 0, default: 1, before: strict_retention_days('retention.ended_days of config/settings.yaml')},
            history_days: {type: 'int', min: 0, default: 365, before: strict_retention_days('retention.history_days of config/settings.yaml')},
        }),

        flows: make(settings.flows, {
            password: {
                enabled: 'bool',
                allow_username: {type: 'bool', default: true},
                allow_email: {type: 'bool', default: true},
                min_password_length: {type: 'int', min: 4, max: 32, default: 8, before: strict_int('AUTHWALL_PASSWORD_MIN', {min: 4, max: 32})},
            },
            magic_link: {
                enabled: 'bool',
                mode: {type: 'str', default: 'auto', before: strict_str},
                max_attempts: {type: 'int', min: 1, default: 5},
            },
            google: {
                enabled: 'bool',
                client_id: {type: 'str', nullable: true},
                client_secret: {type: 'str', nullable: true},
                redirect_url: {type: 'str', nullable: true, before: strict_link_url('AUTHWALL_GOOGLE_REDIRECT_URL', 'https://auth.example.com/auth/google/callback')},
            },
            github: {
                enabled: 'bool',
                client_id: {type: 'str', nullable: true},
                client_secret: {type: 'str', nullable: true},
                redirect_url: {type: 'str', nullable: true, before: strict_link_url('AUTHWALL_GITHUB_REDIRECT_URL', 'https://auth.example.com/auth/github/callback')},
            },
            microsoft: {
                enabled: 'bool',
                client_id: {type: 'str', nullable: true},
                client_secret: {type: 'str', nullable: true},
                redirect_url: {type: 'str', nullable: true, before: strict_link_url('AUTHWALL_MICROSOFT_REDIRECT_URL', 'https://auth.example.com/auth/microsoft/callback')},
            },
            facebook: {
                enabled: 'bool',
                client_id: {type: 'str', nullable: true},
                client_secret: {type: 'str', nullable: true},
                redirect_url: {type: 'str', nullable: true, before: strict_link_url('AUTHWALL_FACEBOOK_REDIRECT_URL', 'https://auth.example.com/auth/facebook/callback')},
            },
            twitter: {
                enabled: 'bool',
                client_id: {type: 'str', nullable: true},
                client_secret: {type: 'str', nullable: true},
                redirect_url: {type: 'str', nullable: true, before: strict_link_url('AUTHWALL_TWITTER_REDIRECT_URL', 'https://auth.example.com/auth/twitter/callback')},
            },
            discord: {
                enabled: 'bool',
                client_id: {type: 'str', nullable: true},
                client_secret: {type: 'str', nullable: true},
                redirect_url: {type: 'str', nullable: true, before: strict_link_url('AUTHWALL_DISCORD_REDIRECT_URL', 'https://auth.example.com/auth/discord/callback')},
            },
        }),

        mailer: make(settings.mailer, {
            enabled: {type: 'bool', default: true},
            provider: {type: 'enum', options: ['auto', 'fake', 'resend', 'mailjet', 'ses', 'smtp'], before: strict_enum('AUTHWALL_MAILER', ['auto', 'fake', 'resend', 'mailjet', 'ses', 'smtp'])},
            resend: {
                key: {type: 'str', nullable: true},
                from: {type: 'str', nullable: true},
            },
            mailjet: {
                key: {type: 'str', nullable: true},
                secret: {type: 'str', nullable: true},
                from: {type: 'str', nullable: true},
            },
            ses: {
                region: {type: 'str', default: 'us-east-1', before: strict_str},
                key: {type: 'str', nullable: true},
                secret: {type: 'str', nullable: true},
                session_token: {type: 'str', nullable: true},
                from: {type: 'str', nullable: true},
            },
            smtp: {
                url: {type: 'str', nullable: true, before: strict_smtp_url},
                from: {type: 'str', nullable: true, before: strict_smtp_from},
            },
        }),
    };

    config.upstream.set_headers = parse_set_headers(config.upstream.set_headers);
    config.upstream.unset_headers = parse_unset_headers(config.upstream.unset_headers);

    config.mailer.provider = resolve_mailer_provider(config.mailer);
    validate_mailer(config.mailer);

    if (config.mailer.provider === 'fake' && (settings.mailer?.provider !== 'fake')) {
        config.mailer.enabled = false;
    }

    config.sentry.enabled = Boolean(config.sentry.dsn);

    Object.assign(config.flows.magic_link, parse_magic_link_setting(config.flows.magic_link.mode, {mailer_enabled: config.mailer.enabled}));
    Object.assign(config.confirm_email, parse_magic_link_setting(config.confirm_email.mode, {
        mailer_enabled: config.mailer.enabled,
        env_name: 'AUTHWALL_CONFIRM_EMAIL',
    }));
    // Off, a sign-up asks to confirm nothing; an address added later is still
    // confirmed, by its link alone: no page shows a box for a code then.
    if (!config.confirm_email.enabled) {
        config.confirm_email.mode = 'link';
    }

    // A provider is on with all three of its variables and off with none of
    // them. One or two of them is a mistake, and the start is refused, naming
    // what is missing (AW-126): dropped with a warning, the provider left the
    // flows to their automatic choice, which opened the password form and its
    // sign-up in its place.
    for (const [name, label] of [['google', 'Google'], ['github', 'GitHub'], ['microsoft', 'Microsoft'], ['facebook', 'Facebook'], ['twitter', 'X'], ['discord', 'Discord']]) {
        const flow = config.flows[name];
        const missing = ['client_id', 'client_secret', 'redirect_url'].filter(v => !flow[v]);
        if (!flow.enabled || !missing.length) {
            continue;
        }
        if (missing.length === 3) {
            flow.enabled = false;
            continue;
        }
        const names = missing.map(v => `AUTHWALL_${name.toUpperCase()}_${v.toUpperCase()}`);
        throw new Error(`${label} sign-in is half set up: ${names.join(' and ')} ${(names.length === 1) ? 'is' : 'are'} missing. Set all three of its variables, or none.`);
    }

    const flows_settings = {
        password_enabled: config.flows.password.enabled,
        username_enabled: config.flows.password.allow_username,
        email_enabled: config.flows.password.allow_email,
        magic_link_enabled: config.flows.magic_link.enabled,
        magic_link_mode: config.flows.magic_link.mode,
        mailer_enabled: config.mailer.enabled,
        google_enabled: config.flows.google.enabled,
        github_enabled: config.flows.github.enabled,
        microsoft_enabled: config.flows.microsoft.enabled,
        facebook_enabled: config.flows.facebook.enabled,
        twitter_enabled: config.flows.twitter.enabled,
        discord_enabled: config.flows.discord.enabled,
    };
    const flows = parse_flows_setting(env.AUTHWALL_FLOWS, flows_settings);
    Object.assign(config.flows.password, flows.password);
    Object.assign(config.flows.magic_link, flows.magic_link);
    Object.assign(config.flows.google, flows.google);
    Object.assign(config.flows.github, flows.github);
    Object.assign(config.flows.microsoft, flows.microsoft);
    Object.assign(config.flows.facebook, flows.facebook);
    Object.assign(config.flows.twitter, flows.twitter);
    Object.assign(config.flows.discord, flows.discord);

    resolve_email_verification_required(config);
    validate_email_verification_required(config);
    // The AUTHWALL_FLOWS that turns flows off, named by a refusal as a way
    // out only when the start with it gets through.
    function flows_off(names) {
        return flows_off_that_start(env, config, flows_settings, names);
    }
    validate_email_access_rules(config, flows_off);

    if (config.cookie.same_site === 'none' && !config.cookie.secure) {
        throw new Error('cookie.same_site=none requires cookie.secure=true');
    }
    assert_strict_cookie_without_providers(config, flows_off);
    assert_secure_cookie_over_https(config);
    assert_cookie_domain_holds_public_host(config, public_url_given);
    assert_upstream_not_authwall(config);

    return config;
}

// A provider's sign-in comes back by a navigation the provider's page
// starts, which carries no SameSite=Strict cookie in any browser: the
// sign-in's state is not found, and every provider sign-in landed on the
// sign-in page, signed out, with no word. Strict with a provider on stops
// the start, naming both.
function assert_strict_cookie_without_providers(config, flows_off)
{
    if (config.cookie.same_site !== 'strict') {
        return;
    }
    const name_by_flow = {google: 'Google', github: 'GitHub', microsoft: 'Microsoft', facebook: 'Facebook', twitter: 'X', discord: 'Discord'};
    const names = Object.keys(name_by_flow).filter(v => config.flows[v].enabled).map(v => name_by_flow[v]);
    if (names.length) {
        const flows = flows_off(Object.keys(name_by_flow));
        const off = flows ? `, or turn the providers off with AUTHWALL_FLOWS=${flows}` : '';
        throw new Error(`AUTHWALL_COOKIE_SAMESITE=strict cannot hold a sign-in with ${names.join(', ')}: the way back from a provider is a navigation its page starts, which carries no SameSite=Strict cookie; set AUTHWALL_COOKIE_SAMESITE=lax${off} (docs/config.md)`);
    }
}

// An upstream at Authwall's own address passed every request back to
// Authwall, without end, behind a health check that said OK; in a container
// localhost is Authwall itself. Plainly its own address stops the start: the
// port it listens on at a host of this machine, or the public URL's origin.
// Another name for it is caught at the first request (508). The refusal
// shows the URL's origin alone: a password or a key written in the URL
// stays out of the log.
function assert_upstream_not_authwall(config)
{
    const upstream = new URL(config.upstream.url);
    const upstream_port = upstream.port || ((upstream.protocol === 'https:') ? '443' : '80');
    const own_hosts = ['localhost', '127.0.0.1', '[::1]', '0.0.0.0', '[::]', config.listen, `[${config.listen}]`];
    if ((upstream_port === String(config.port)) && own_hosts.includes(upstream.hostname)) {
        throw new Error(`AUTHWALL_UPSTREAM_URL ${upstream.origin} is Authwall's own address, where it listens: give the app's address; in a container localhost is Authwall itself (docs/config.md)`);
    }
    if (upstream.origin === new URL(config.public_url).origin) {
        throw new Error(`AUTHWALL_UPSTREAM_URL ${upstream.origin} is AUTHWALL_PUBLIC_URL's origin, Authwall itself: give the app's address (docs/config.md)`);
    }
}

// A browser keeps no Secure cookie a plain-http site sets (WebKit not even
// from localhost): AUTHWALL_COOKIE_SECURE=true over http started, and every
// sign-in landed on the sign-in page again, with no error.
function assert_secure_cookie_over_https(config)
{
    if (config.cookie.secure && config.public_url.startsWith('http://')) {
        throw new Error(`AUTHWALL_COOKIE_SECURE=true needs an https:// AUTHWALL_PUBLIC_URL: browsers keep no Secure cookie from ${config.public_url}`);
    }
}

// A browser keeps no cookie whose Domain does not hold the host that sets
// it (RFC 6265, 5.3): a cookie domain apart from AUTHWALL_PUBLIC_URL's host
// started, and every sign-in answered 200 with nobody signed in after. A
// host that is an IP address is held by that address alone. Left unset,
// the public URL is a default no browser uses, and Authwall reached by a
// name of the cookie domain signs people in as before: nothing is checked
// then.
function assert_cookie_domain_holds_public_host(config, public_url_given)
{
    const domain = config.cookie.domain?.replace(/^\./, '').toLowerCase();
    if (!domain || (public_url_given === undefined)) {
        return;
    }
    const host = new URL(public_url_given).hostname;
    if ((host === domain) || (!net.isIP(host) && host.endsWith(`.${domain}`))) {
        return;
    }
    throw new Error(`AUTHWALL_COOKIE_DOMAIN=${config.cookie.domain} does not hold ${host}, AUTHWALL_PUBLIC_URL's host: browsers keep no cookie of that domain from ${public_url_given}, and nobody could sign in; write ${host} or a domain above it, or leave it unset`);
}

function secret_hkdf(secret, namespace)
{
    return Buffer.from(crypto.hkdfSync('sha256', secret, 'authwall', namespace, 32)).toString('base64url');
}

function load_secret(env)
{
    if (env.AUTHWALL_SECRET) {
        validate_secret(env.AUTHWALL_SECRET, 'AUTHWALL_SECRET');
        return env.AUTHWALL_SECRET;
    }

    try {
        const secret = fs.readFileSync(secret_key_file, {encoding: 'utf8'}).trim();
        validate_secret(secret, secret_key_file);
        return secret;
    }
    catch (error) {
        if (error.code !== 'ENOENT') {
            throw data_access_error(error, `The secret key ${secret_key_file}`, 'read');
        }
    }

    // Written whole to a file of its own, then linked into place: written in
    // place, a start that ran out of room left the key cut short (AW-211).
    // At 20 bytes every start after it stopped, at 40 Authwall ran on the
    // shorter key, with no word. A link never replaces a key there, as 'wx'
    // never did: two starts at once use the key the first one linked.
    const secret = crypto.randomBytes(32).toString('base64url');
    const secret_temp_file = fs_path_resolve(data_dir, `.secret-${crypto.randomBytes(8).toString('hex')}.key`);
    using _ = {[Symbol.dispose]: () => fs.rmSync(secret_temp_file, {force: true})};
    try {
        fs.writeFileSync(secret_temp_file, `${secret}\n`, {encoding: 'utf8', mode: 0o600, flag: 'wx'});
        secret_key_link(secret_temp_file, secret);
        return secret;
    }
    catch (error) {
        if (error.code !== 'EEXIST') {
            throw data_access_error(error, `The secret key ${secret_key_file}`, 'written');
        }
        const existing_secret = fs.readFileSync(secret_key_file, {encoding: 'utf8'}).trim();
        validate_secret(existing_secret, secret_key_file);
        return existing_secret;
    }
}

// Links the key written whole in `temp_file` as data/secret.key, never over
// a key there (EEXIST). A data folder that makes no hard links (vfat, exFAT,
// some SMB shares) refuses the link: EPERM, as link(2) says for Linux, or
// ENOTSUP or ENOSYS, what a file system or its driver answers to an
// operation it does not support. There the key is written in place, as
// before: a start that runs out of room there can still leave it cut short.
function secret_key_link(temp_file, secret)
{
    try {
        fs.linkSync(temp_file, secret_key_file);
    }
    catch (error) {
        if (!['EPERM', 'ENOTSUP', 'ENOSYS'].includes(error.code)) {
            throw error;
        }
        fs.writeFileSync(secret_key_file, `${secret}\n`, {encoding: 'utf8', mode: 0o600, flag: 'wx'});
    }
}

// Makes a folder of data/, and stops the start, naming it and the fix, when
// the user Authwall runs as cannot write it.
function make_writable_dir(dir, what)
{
    try {
        fs.mkdirSync(dir, {recursive: true});
        fs.accessSync(dir, fs.constants.W_OK);
    }
    catch (error) {
        throw data_access_error(error, what, 'written');
    }
}

// A file or folder of data/ that refuses Authwall's user, told with its fix:
// the data folder given to that user, or mounted writable. Any other failure
// is returned as it is.
function data_access_error(error, what, verb)
{
    if (error.code === 'EROFS') {
        return new Error(`${what} is on a read-only file system: mount the data folder ${data_dir} writable (docs/getting-started.md, Where data lives)`);
    }
    if (!['EACCES', 'EPERM'].includes(error.code)) {
        return error;
    }
    return new Error(`${what} cannot be ${verb} by user ${process.getuid()}, which Authwall runs as: chown -R ${process.getuid()}:${process.getgid()} the data folder ${data_dir}, or the host folder mounted there (docs/getting-started.md, Where data lives)`);
}

function validate_secret(secret, source)
{
    if (secret.length < 32) {
        throw new Error(`${source} must be at least 32 characters`);
    }
}

// The variable's list, or config/settings.yaml's when it is not set. An
// entry that can never match a request stops the start, naming where it was
// written: one with no leading "/" was dropped without a word, and the
// others were kept as exact paths no request has, so the path stayed private.
function parse_paths(env, settings, name, key)
{
    const value = env[name] ?? settings[key];
    if (!value) {
        return [];
    }
    const source = (env[name] === undefined) ? `config/settings.yaml ${key}` : name;
    const items = Array.isArray(value) ? value : String(value).split(/[;,\r\n]+/);
    const out = items.map(v => String(v).trim()).filter(Boolean);
    for (const entry of out) {
        const why = format_path_never_matches(entry);
        if (why) {
            throw new Error(`${source}: "${entry}" never matches a request, ${why}`);
        }
    }
    return out;
}

// What a request's path is matched as (path_matches on canonical_path):
// an exact path, or a prefix ending in "/*", each as the path is decoded,
// with no query, no "." or ".." segment and no "//". Why an entry can never
// match one, with what to write; null for an entry written so.
function format_path_never_matches(entry)
{
    if (entry[0] !== '/') {
        return format_rewrite_hint('whose path starts with "/"', `/${entry}`);
    }
    const query_at = entry.search(/[?#]/);
    if (query_at !== -1) {
        return format_rewrite_hint('whose path is matched without its query', entry.slice(0, query_at));
    }
    const path = entry.endsWith('/*') ? entry.slice(0, -1) : entry;
    if (path.includes('*')) {
        return 'since "*" stands for the rest of a path only as a final "/*", as in "/lib/*"';
    }
    const decoded = canonical_path(path);
    if (decoded === null) {
        return 'whose path has no "." or ".." segment, no "//" and no "\\"';
    }
    if (decoded !== path) {
        return format_rewrite_hint('whose path is matched decoded', `${decoded}${entry.slice(path.length)}`);
    }
    return null;
}

// The reason with the entry to write instead, when that one can match a
// request; else why it never matches either, so the start never names an
// entry it refuses in turn ("*.js" told to write "/*.js").
function format_rewrite_hint(why, rewrite)
{
    return format_path_never_matches(rewrite) ?? `${why}: write "${rewrite}"`;
}

// "eng.corp.test by corp.test", or the entry alone where it is denied as
// written.
function format_denial(denial)
{
    return (denial.allowed === denial.denied) ? denial.allowed : `${denial.allowed} by ${denial.denied}`;
}

function validate_authwall_env_names(env, settings_text)
{
    const allowed = new Set(known_authwall_env_names);
    for (const match of settings_text.matchAll(/\$\{(AUTHWALL_[A-Z0-9_]+)}/g)) {
        allowed.add(match[1]);
    }

    const unknown = Object.keys(env).filter(v => v.startsWith('AUTHWALL_') && !allowed.has(v)).sort();
    if (unknown.length) {
        throw new Error(`Unrecognized AUTHWALL env var(s): ${unknown.join(', ')}`);
    }
}

// A settings file kept from an older version, or one whose line was written
// over, has no place for a variable: it would change nothing, without a word,
// and sign-up switched off would stay on (AW-133). An empty variable asks
// for nothing.
function assert_env_read(env, settings_parsed)
{
    const read = new Set([...env_names_read_here, ...yaml_var_names(settings_parsed)]);
    const unread = Object.keys(env).filter(v => v.startsWith('AUTHWALL_') && !read.has(v) && !is_unset(env[v])).sort();
    if (unread.length) {
        throw new Error(`config/settings.yaml does not read ${unread.join(', ')}: the file is older than this Authwall, or its line was replaced. Put the line of this version's file back, or unset the variable`);
    }
}

function load_authwall_env_names()
{
    const text = fs.readFileSync(authwall_env_vars_file, {encoding: 'utf8'});
    return new Set(text.split(/\r?\n/).map(v => v.trim()).filter(Boolean));
}

function validate_mailer(mailer)
{
    if (!mailer.enabled) {
        return;
    }

    if (mailer.provider === 'fake') {
        return;
    }

    if (mailer.provider === 'resend') {
        if (!mailer.resend.key || !mailer.resend.from) {
            throw new Error('mailer.provider=resend requires mailer.resend.key and mailer.resend.from');
        }
        return;
    }

    if (mailer.provider === 'mailjet') {
        if (!mailer.mailjet.key || !mailer.mailjet.secret || !mailer.mailjet.from) {
            throw new Error('mailer.provider=mailjet requires mailer.mailjet.key, mailer.mailjet.secret, and mailer.mailjet.from');
        }
        return;
    }

    if (mailer.provider === 'ses') {
        if (!mailer.ses.key || !mailer.ses.secret || !mailer.ses.from) {
            throw new Error('mailer.provider=ses requires mailer.ses.key, mailer.ses.secret, and mailer.ses.from');
        }
        return;
    }

    if (mailer.provider === 'smtp') {
        if (!mailer.smtp.url || !mailer.smtp.from) {
            throw new Error('mailer.provider=smtp requires mailer.smtp.url and mailer.smtp.from (AUTHWALL_SMTP_URL and AUTHWALL_SMTP_FROM)');
        }
        return;
    }

    throw new Error(`Invalid mailer.provider: ${mailer.provider}`);
}

function validate_email_verification_required(config)
{
    if (!config.confirm_email.required) {
        return;
    }

    if (!email_flow_enabled(config) && !config.flows.facebook.enabled) {
        throw new Error('AUTHWALL_CONFIRM_EMAIL_REQUIRED requires the email flow or Facebook to be enabled');
    }

    // A confirmation nobody is sent can never be met: every account from
    // email sign-up or Facebook would wait at it for good. Under an allow list
    // it cannot be turned off either (AW-01).
    if (!config.confirm_email.enabled) {
        const allow_rules = [...config.access.allowed_emails, ...config.access.allowed_domains];
        // No mailer, no confirmation, whatever AUTHWALL_CONFIRM_EMAIL says: a
        // mode set with no mailer is refused where the setting is read. The
        // mailer is the way out then, and a mode is named only beside one.
        if (!config.mailer.enabled) {
            const ways_out = allow_rules.length
                ? 'configure a mailer (AUTHWALL_MAILER) with AUTHWALL_CONFIRM_EMAIL unset'
                : 'configure a mailer (AUTHWALL_MAILER) with AUTHWALL_CONFIRM_EMAIL unset, or turn AUTHWALL_CONFIRM_EMAIL_REQUIRED off';
            throw new Error(`AUTHWALL_CONFIRM_EMAIL_REQUIRED needs a confirmation to send, and there is no mailer to send it: ${ways_out}`);
        }
        const ways_out = allow_rules.length
            ? 'set AUTHWALL_CONFIRM_EMAIL to link, code or link_and_code'
            : 'set AUTHWALL_CONFIRM_EMAIL to link, code or link_and_code, or turn AUTHWALL_CONFIRM_EMAIL_REQUIRED off';
        throw new Error(`AUTHWALL_CONFIRM_EMAIL_REQUIRED needs a confirmation to send, and AUTHWALL_CONFIRM_EMAIL sends none: ${ways_out}`);
    }
}

// Email access rules admit an account by its verified addresses, so a username
// alone can neither register nor sign in under them. With no flow that brings
// an email in — email+password, magic link, or an OAuth provider — the rules
// describe a door nobody can enter, and the startup summary would announce
// "only listed domains can sign in" over it. Refuse to start instead, as a
// contradictory AUTHWALL_CONFIRM_EMAIL_REQUIRED already does.
function validate_email_access_rules(config, flows_off)
{
    const configured = [
        ['AUTHWALL_ALLOWED_EMAILS', config.access.allowed_emails],
        ['AUTHWALL_ALLOWED_DOMAINS', config.access.allowed_domains],
        ['AUTHWALL_DENIED_EMAILS', config.access.denied_emails],
        ['AUTHWALL_DENIED_DOMAINS', config.access.denied_domains],
    ].filter(([_, values]) => values.length).map(([name]) => name);
    if (!configured.length) {
        return;
    }

    if (!email_flow_enabled(config) && !config.flows.magic_link.enabled && !oauth_flow_enabled(config)) {
        throw new Error(`Email access rules (${configured.join(', ')}) require an email, magic link, or OAuth flow to be enabled: a username alone cannot satisfy them`);
    }

    // An address typed into email sign-up proves nothing until it is
    // confirmed; with confirmation off it would pass an allow list as typed
    // (AW-01). Facebook's is pending the same way: Facebook never says it
    // confirmed it (AW-05). Both go off together: chosen automatically, the
    // email flow comes on with Facebook gone.
    const allow_rules = configured.filter(v => v.startsWith('AUTHWALL_ALLOWED_'));
    const pending_flows = [email_flow_enabled(config) && 'the email flow', config.flows.facebook.enabled && 'Facebook'].filter(Boolean);
    if (allow_rules.length && pending_flows.length && !config.confirm_email.required) {
        const flows = flows_off(['email', 'facebook']);
        const disable = flows ? `, or disable ${pending_flows.join(' and ')} with AUTHWALL_FLOWS=${flows}` : '';
        // The same here: with no mailer it is the mailer that is named.
        if (!config.mailer.enabled) {
            throw new Error(`Email allow rules (${allow_rules.join(', ')}) need confirmed addresses, and there is no mailer to send a confirmation: configure a mailer (AUTHWALL_MAILER) with AUTHWALL_CONFIRM_EMAIL and AUTHWALL_CONFIRM_EMAIL_REQUIRED unset${disable}`);
        }
        if (!config.confirm_email.enabled) {
            throw new Error(`Email allow rules (${allow_rules.join(', ')}) need confirmed addresses, and AUTHWALL_CONFIRM_EMAIL sends no confirmation: set it to link, code or link_and_code with AUTHWALL_CONFIRM_EMAIL_REQUIRED unset or true${disable}`);
        }
        throw new Error(`Email allow rules (${allow_rules.join(', ')}) need confirmed addresses: set AUTHWALL_CONFIRM_EMAIL_REQUIRED=true${disable}`);
    }

    // An allowed address loses only to a denied address of the same mailbox,
    // whatever its +tag or spelling; an allowed domain to a denied domain that
    // is it or holds it, as corp.test holds eng.corp.test (authorize_email).
    // When the deny lists take away every allowed entry, nobody can sign in.
    const access = config.access;
    const email_denials = denials_of(access.allowed_emails, access.denied_emails, is_email_denied_by);
    const domain_denials = denials_of(access.allowed_domains, access.denied_domains, is_domain_denied_by);
    if (allow_rules.length && (email_denials.length === access.allowed_emails.length) && (domain_denials.length === access.allowed_domains.length)) {
        const deny_rules = [email_denials.length && 'AUTHWALL_DENIED_EMAILS', domain_denials.length && 'AUTHWALL_DENIED_DOMAINS'].filter(Boolean);
        const entries = [...email_denials, ...domain_denials].map(format_denial).join(', ');
        throw new Error(`Every allowed entry is also denied (${entries}): nobody can sign in; take one out of ${deny_rules.join(' or ')}, or allow another (docs/config.md, Access rules)`);
    }
}

// Each allowed entry a deny list takes away, beside the denied entry that
// takes it: {allowed: 'eng.corp.test', denied: 'corp.test'}.
function denials_of(allowed_entries, denied_entries, is_denied_by)
{
    const out = [];
    for (const allowed_entry of allowed_entries) {
        const denied_entry = denied_entries.find(v => is_denied_by(allowed_entry, v));
        if (denied_entry !== undefined) {
            out.push({allowed: allowed_entry, denied: denied_entry});
        }
    }
    return out;
}

// Unset, confirmation is required where an address comes in pending: from the
// email flow, and from Facebook under an allow list (AW-05), which must not
// admit an address before it is confirmed. With AUTHWALL_CONFIRM_EMAIL off no
// confirmation is sent, so none is required.
function resolve_email_verification_required(config)
{
    if (config.confirm_email.required === null) {
        const allow_rules = [...config.access.allowed_emails, ...config.access.allowed_domains];
        config.confirm_email.required = config.confirm_email.enabled && (email_flow_enabled(config) || (config.flows.facebook.enabled && (allow_rules.length > 0)));
    }
}

function email_flow_enabled(config)
{
    return config.flows.password.enabled && config.flows.password.allow_email;
}

function oauth_flow_enabled(config)
{
    return ['google', 'github', 'microsoft', 'facebook', 'twitter', 'discord'].some(name => config.flows[name].enabled);
}

// The AUTHWALL_FLOWS that turns these flows off, when the start with it
// gets through; else null. Listed, they are taken out of the list; chosen
// automatically, the choice is made again without them. None left is no
// way out: an empty AUTHWALL_FLOWS is the automatic choice, which turns them
// on again by the mailer or the provider's keys.
function flows_off_that_start(env, config, flows_settings, names)
{
    const auto = ['', 'auto'].includes(String(env.AUTHWALL_FLOWS ?? '').trim().toLowerCase());
    const off = Object.fromEntries(names.map(v => [`${v}_enabled`, false]));
    const flows = auto ? parse_flows_setting('auto', {...flows_settings, ...off}) : config.flows;
    const left = flow_names_from_flows(flows).filter(v => !names.includes(v));
    if (!left.length) {
        return null;
    }
    const out = left.join(',');
    try {
        make_config({...env, AUTHWALL_FLOWS: out});
        return out;
    }
    catch (error) {
        // Refused in turn, as the start refuses, by a plain Error: not a way
        // out. Anything else is a fault, and goes up.
        if (error.constructor !== Error) {
            throw error;
        }
        return null;
    }
}

function resolve_mailer_provider(mailer)
{
    if (mailer.provider && mailer.provider !== 'auto') {
        return mailer.provider;
    }

    if (mailer.resend.key && mailer.resend.from) {
        return 'resend';
    }

    if (mailer.mailjet.key && mailer.mailjet.secret && mailer.mailjet.from) {
        return 'mailjet';
    }

    if (mailer.ses.key && mailer.ses.secret && mailer.ses.from) {
        return 'ses';
    }

    if (mailer.smtp.url && mailer.smtp.from) {
        return 'smtp';
    }

    return 'fake';
}

function get_knexvars(env)
{
    const db = env.AUTHWALL_DB;
    if (!db) {
        return knexfile.sqlite;
    }

    // sqlite:///absolute/path.sqlite3 or sqlite://relative/path.sqlite3 — a
    // dedicated file, so tests and side deployments stop sharing data/db.sqlite3.
    if (db.startsWith('sqlite://')) {
        const filename = db.slice('sqlite://'.length);
        if (!filename) {
            throw new Error('AUTHWALL_DB=sqlite:// requires a file path, e.g. sqlite:///var/lib/authwall/db.sqlite3');
        }
        return {...knexfile.sqlite, connection: {filename: fs_path_resolve(filename)}};
    }

    if (db.startsWith('mysql://')) {
        assert_database_url_parses(db);
        return knexfile.mysql;
    }

    if (db.startsWith('postgres://') || db.startsWith('postgresql://')) {
        assert_database_url_parses(db);
        return knexfile.postgres;
    }

    throw new Error('AUTHWALL_DB must use sqlite://, mysql://, postgres://, or postgresql://');
}

// A database URL the driver cannot read stops the start here, named by its
// variable and never by its text: the driver's own error quoted the URL
// whole, its password with it, after thirty tries to connect.
function assert_database_url_parses(db)
{
    if (!URL.canParse(db)) {
        throw new Error('AUTHWALL_DB is not a URL a database driver can read: check its host and its port, and write a #, ? or / of the password as %23, %3F or %2F, as in mysql://user:password@host:3306/database');
    }
}

function parse_access_emails(value, env_name)
{
    return parse_domains(value).map(v => normalize_access_email(v, env_name));
}

function normalize_access_email(email, env_name)
{
    const out = normalize_email(email);
    if (!out || !/^[^@\s,;]+@[^@\s,;]+$/.test(out)) {
        throw new Error(`${env_name} contains invalid email: ${JSON.stringify(email)}`);
    }
    return out;
}

// A domain entry is compared with an address's domain, so one that is no
// domain name, as "@evil.test", "*.evil.test" or "evil.test;other.test",
// matches nobody: denied, its domain still signed in; allowed, it let no
// one in (AW-47). It stops the start instead, as an address that is none
// does.
function parse_access_domains(value, env_name)
{
    const out = parse_domains(value);
    for (const domain of out) {
        if (!is_domain_name(domain)) {
            throw new Error(`${env_name} contains invalid domain: ${JSON.stringify(domain)}; write each domain alone, as corp.test, split by commas`);
        }
    }
    return out;
}

// Labels of letters, in any script, digits and inner hyphens, split by
// single dots: no "@", "*", scheme, port, path or space.
function is_domain_name(value)
{
    const label = /^[\p{L}\p{M}\p{N}](?:[\p{L}\p{M}\p{N}-]{0,61}[\p{L}\p{M}\p{N}])?$/u;
    return (value.length <= 253) && value.split('.').every(v => label.test(v));
}

module.exports = make_config;

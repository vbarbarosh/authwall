const BadGateway = require('./helpers/errors/BadGateway');
const BadRequest = require('./helpers/errors/BadRequest');
const EmailNotAuthorized = require('./helpers/errors/EmailNotAuthorized');
const Forbidden = require('./helpers/errors/Forbidden');
const HttpError = require('./helpers/errors/HttpError');
const LoopDetected = require('./helpers/errors/LoopDetected');
const SessionStore = require('./helpers/SessionStore');
const TooManyAttempts = require('./helpers/errors/TooManyAttempts');
const Unauthorized = require('./helpers/errors/Unauthorized');
const UserFriendlyError = require('@vbarbarosh/node-helpers/src/errors/UserFriendlyError');
const WebSocketNotFound = require('./helpers/errors/WebSocketNotFound');
const access_refusal_from_identities = require('./helpers/access_refusal_from_identities');
const account_access_refusal = require('./helpers/account_access_refusal');
const als = require('./helpers/als');
const assert_email_templates_readable = require('./helpers/assert/assert_email_templates_readable');
const authenticate_personal_access_token = require('./helpers/authenticate_personal_access_token');
const compile_trust_proxy = require('./helpers/compile_trust_proxy');
const config = require('../config');
const const_auth_event = require('./helpers/const/const_auth_event');
const const_auth_event_status = require('./helpers/const/const_auth_event_status');
const const_cookie = require('./helpers/const/const_cookie');
const const_user_identity = require('./helpers/const/const_user_identity');
const cookie_name_from_set_cookie = require('./helpers/cookie_name_from_set_cookie');
const cookie_signature = require('cookie-signature');
const db = require('../db');
const email_verification_required = require('./helpers/email_verification_required');
const express = require('express');
const express_fingerprint = require('./helpers/express/express_fingerprint');
const express_routes = require('./helpers/express/express_routes');
const express_static_inside = require('./helpers/express/express_static_inside');
const express_session = require('express-session');
const file_read_state = require('./helpers/file_read_state');
const format_hrtime0 = require('./helpers/format/format_hrtime0');
const fs_exists = require('@vbarbarosh/node-helpers/src/fs_exists');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const has_email_access_rules = require('./helpers/has_email_access_rules');
const http = require('http');
const https = require('https');
const httpxy = require('httpxy');
const insert_auth_event = require('./helpers/insert_auth_event');
const is_file_outside_folder = require('./helpers/is_file_outside_folder');
const is_optional_auth_path = require('./helpers/is_optional_auth_path');
const is_origin_form = require('./helpers/is_origin_form');
const is_public_path = require('./helpers/is_public_path');
const landing_middleware = require('./helpers/middleware/landing_middleware');
const log_value_from_string = require('./helpers/log_value_from_string');
const make_failure_counter = require('./helpers/middleware/make_failure_counter');
const make_oauth_flow = require('./helpers/make/make_oauth_flow');
const oauth_provider_discord = require('./oauth_providers/oauth_provider_discord');
const oauth_provider_facebook = require('./oauth_providers/oauth_provider_facebook');
const oauth_provider_github = require('./oauth_providers/oauth_provider_github');
const oauth_provider_google = require('./oauth_providers/oauth_provider_google');
const oauth_provider_microsoft = require('./oauth_providers/oauth_provider_microsoft');
const oauth_provider_twitter = require('./oauth_providers/oauth_provider_twitter');
const personal_access_token_from_authorization = require('./helpers/personal_access_token_from_authorization');
const proxyaddr = require('proxy-addr');
const random_base62 = require('./helpers/random/random_base62');
const random_uid = require('./helpers/random/random_uid');
const random_uid_session = require('./helpers/random/random_uid_session');
const save_session = require('./helpers/save_session');
const session_cookie_count = require('./helpers/session_cookie_count');
const session_cookie_twice_middleware = require('./helpers/middleware/session_cookie_twice_middleware');
const session_email_verification = require('./helpers/models/session_email_verification');
const session_ip_from_request = require('./helpers/session_ip_from_request');
const target_path = require('./helpers/target_path');
const text_fields_middleware = require('./helpers/middleware/text_fields_middleware');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const urlparts = require('@vbarbarosh/node-helpers/src/urlparts');
const urlxxx = require('./helpers/urlxxx');
const {report_to_sentry, sentry_request_context} = require('./services/sentry');

const LOGGED_HEADERS = new Set([
    'user-agent',
    'content-type',
    'content-length',
    'referer',
    'origin',
    'host',
    'x-forwarded-for',
    'x-forwarded-proto',
    'x-real-ip',
]);

// Besides X-Forwarded-*, the headers common upstreams read to re-decide the
// client address, the host or the path Authwall already judged (AW-84):
// RFC 7239 Forwarded (Spring, Symfony, Go), the IIS URL Rewrite ones, and the
// vendor client-address ones (Rails, Laravel, Cloudflare-aware apps).
const FORWARDED_HEADERS = new Set([
    'forwarded',
    'x-real-ip',
    'x-original-url',
    'x-rewrite-url',
    'x-original-host',
    'x-host',
    'x-client-ip',
    'true-client-ip',
    'cf-connecting-ip',
    'x-cluster-client-ip',
    'x-proxyuser-ip',
]);

// The pages' folder, which a theme replaces whole (docs/themes.md), and the
// one page every screen is.
const PAGES_DIR = fs_path_resolve(__dirname, '../design/public_html');

// Set on every request passed to the upstream, made anew at each start: one
// that comes back carrying it was passed on by this very process. A client's
// own value is overwritten, so no client can make a request look looped.
const LOOP_HEADER = 'x-authwall-loop';
const LOOP_TOKEN = random_base62();
const SPA_FILE = `${PAGES_DIR}/spa.html`;

async function create_app()
{
    // A theme mounted without its page, or with one the user Authwall runs as
    // cannot read, would start healthy and show every visitor "Empty page" or
    // an error: the start stops here instead, naming the file.
    const spa_state = await file_read_state(SPA_FILE);
    if (spa_state === 'missing') {
        throw new Error(`The page folder has no spa.html: ${SPA_FILE} (a theme replaces the folder whole: docs/themes.md)`);
    }
    if (spa_state === 'unreadable') {
        throw new Error(`The page folder's spa.html cannot be read by user ${process.getuid()}, which Authwall runs as: ${SPA_FILE} (give it to that user, or make it readable to it: docs/themes.md)`);
    }
    if (await is_file_outside_folder(SPA_FILE, PAGES_DIR)) {
        throw new Error(`The page folder's spa.html is a link that leads out of the folder: ${SPA_FILE} (copy the file into the folder: docs/themes.md)`);
    }

    // With a mailer on, every template is looked for, whatever flows are
    // on (docs/emails.md); with none, no mail is ever sent.
    if (config.mailer.enabled) {
        await assert_email_templates_readable(Object.values(config.emails));
    }

    const app = express();

    // One compiled trust function for both the HTTP path (Express req.ip) and
    // the WebSocket-upgrade path, so a spoofed X-Forwarded-For is resolved the
    // same way on each — and the WS bearer limiter no longer keys every client
    // on the shared proxy address. Configurable via AUTHWALL_TRUST_PROXY.
    const trust_proxy = compile_trust_proxy(config.trust_proxy);
    app.set('trust proxy', trust_proxy);
    app.disable('x-powered-by');

    // Open WebSockets end with their credential (M-04). Every revocation is
    // an /auth request, so each one ends with a check; the lease catches the rest.
    const ws_lease = config.websockets.enabled ? make_ws_lease(config.websockets.recheck_seconds*1000) : null;
    if (ws_lease) {
        app.use('/auth', function (req, res, next) {
            res.on('finish', ws_lease.check);
            next();
        });
    }

    // Response headers for Authwall's own pages and endpoints (everything
    // under /auth). Not applied to proxied upstream responses, which set
    // their own. frame-ancestors/X-Frame-Options stop the sign-in and profile
    // pages from being framed (clickjacking); the rest confine the SPA to its
    // own origin. The SPA loads no external scripts, styles or fonts, so
    // 'self' does not break it; script/style keep 'unsafe-inline' because the
    // page still uses inline handlers — tightening that to a nonce is future
    // work, tracked separately.
    app.use('/auth', security_headers);

    let pending = 0;
    app.use(function (req, res, next) {

        pending++;
        const hrtime0 = process.hrtime();
        // The request's uid is its log group: the id a person reads in "An
        // error occurred [req_…]" finds every line of the request at once.
        req.uid = random_uid('req_');
        const logger = als.logger.spawn({group_uid: req.uid, decorate: v => `[+${format_hrtime0(hrtime0, 4)}] ${v}`});

        const headers = Object.fromEntries(Object.keys(req.headers).filter(v => LOGGED_HEADERS.has(v)).map(k => [k, req.headers[k]]));
        if (headers.referer) {
            // The reset and magic-link pages carry their token in the address
            // bar, so every request they make repeats it in Referer.
            headers.referer = urlxxx(headers.referer);
        }
        logger.write(`[req_begin] ${req.method} ${JSON.stringify(urlxxx(req.url))} ${JSON.stringify(express_fingerprint(req))} ${JSON.stringify(headers)}`);

        res.on('close', function () {
            pending--;
            logger.write(`[res_close] ${res.statusCode} ${JSON.stringify(res.statusMessage)} pending=${pending}`);
        });
        req.on('error', function (error) {
            logger.write(`[req_error] ${JSON.stringify({...error, message: error.message, stack: error.stack && error.stack.split(/\n\s*/)}, null, 4)}`);
        });

        als.run({logger}, () => next());
    });

    // Every path decision below reads req.path; a target it cannot judge the
    // way the upstream will is refused first (see is_origin_form).
    app.use(function (req, res, next) {
        if (is_origin_form(req.url)) {
            next();
            return;
        }
        als.logger.write(`[bad_request_target] ${req.method} ${JSON.stringify(urlxxx(req.url))}`);
        next(new BadRequest());
    });

    // A request this Authwall itself passed on has come back: the upstream
    // is Authwall under another name (in a container, localhost is Authwall
    // itself), and it would be passed on again, without end. Before the
    // sign-in check: a public path is where it loops.
    app.use(function (req, res, next) {
        if (req.headers[LOOP_HEADER] !== LOOP_TOKEN) {
            next();
            return;
        }
        als.logger.write(`[upstream_loop] ${req.method} ${JSON.stringify(urlxxx(req.url))}`);
        next(new LoopDetected());
    });

    // Everything below the session middleware that touches req.session
    // writes a row per cookieless request. Health probes and static assets
    // never need a session, so they are answered before it is loaded.
    express_routes(app, require('./routes/health'));
    app.use('/auth/uploads', express_static_inside(config.uploads_dir));
    // Support for mountable design. The page folder is served before the
    // session, so a logo costs no session row, and so ahead of Authwall's own
    // routes: a file named as one of them (sidecar.html, status.html)
    // answered in its place, and a theme's sidecar.html let everyone through.
    // The folder steps aside for every GET route, filled in below once they
    // are all registered.
    const route_paths = new Set();
    const pages_static = express_static_inside(PAGES_DIR, {extensions: ['html']});
    app.use('/auth/', function (req, res, next) {
        if (route_paths.has(route_path_key(req.baseUrl + req.path))) {
            next();
            return;
        }
        pages_static(req, res, next);
    });

    app.use('/auth', express.json());
    app.use('/auth', express.urlencoded({extended: false}));
    app.use('/auth', landing_middleware);

    // always send secure cookies when told so
    if (config.cookie.secure) {
        app.use(function (req, res, next) {
            req.headers['x-forwarded-proto'] = 'https';
            next();
        });
    }

    // Before the session reads it: a request carrying it twice is decided by
    // neither copy (AW-131 in every mode).
    app.use(session_cookie_twice_middleware);
    app.use(express_session({
        // Its own name: an upstream that is an Express app keeps connect.sid
        // for itself (AW-19).
        name: const_cookie.session,
        genid: random_uid_session,
        store: new SessionStore(),
        resave: false,
        saveUninitialized: false,
        secret: config.secrets.express_session,
        // true: The "X-Forwarded-Proto" header will be used | https://github.com/expressjs/session#proxy
        proxy: config.cookie.secure || undefined,
        cookie: {
            httpOnly: true,
            domain: config.cookie.domain,
            path: config.cookie.path,
            sameSite: config.cookie.same_site,
            secure: config.cookie.secure,
            maxAge: config.cookie.max_age_days*86400000,
        },
    }));
    // A signed-in session's address is the one it was last used from, as
    // the sessions page shows it beside its last use (docs/security.md): it
    // kept the sign-in one, so a cookie copied and used from another network
    // showed its owner's address.
    app.use(function (req, res, next) {
        const ip = session_ip_from_request(req);
        if (req.session?.user_id && ip && (req.session.ip !== ip)) {
            req.session.ip = ip;
        }
        next();
    });
    app.use('/auth', function (req, res, next) {
        if (req.session && !req.session.ip) {
            req.session.ip = session_ip_from_request(req);
            req.session.ua = req.headers['user-agent'] ?? 'n/a';
        }
        if (req.session && !req.session.csrf_token) {
            req.session.csrf_token = random_base62();
        }
        next();
    });
    // After the session, so the refusal's words reach the page.
    app.use('/auth', text_fields_middleware);
    app.use(sentry_request_context);

    const bearer_miss_limiter = config.personal_access_tokens.enabled
        ? make_failure_counter(20, 15*60*1000)
        : null;
    if (bearer_miss_limiter) {
        app.use(make_personal_access_token_auth(bearer_miss_limiter));
    }
    else {
        app.use(personal_access_token_refuse);
    }

    // Wrong one-time codes per IP, across addresses: magic-link and email-verify (AW-02).
    app.locals.wrong_codes = make_failure_counter(20, 15*60*1000);

    app.get('/auth', function (req, res) {
        if (req.session?.user_id) {
            res.redirect(config.pages.profile);
        }
        else {
            res.redirect(config.pages.sign_in);
        }
    });

    express_routes(app, require('./routes/status'));

    // 🐛️ Devs only
    // express_routes(app, require('./routes/dev'));

    if (config.flows.magic_link.enabled) {
        express_routes(app, require('./routes/magic_link'));
    }
    if (config.flows.github.enabled) {
        express_routes(app, make_oauth_flow(oauth_provider_github));
    }
    if (config.flows.google.enabled) {
        express_routes(app, make_oauth_flow(oauth_provider_google));
    }
    if (config.flows.microsoft.enabled) {
        express_routes(app, make_oauth_flow(oauth_provider_microsoft));
    }
    if (config.flows.facebook.enabled) {
        express_routes(app, make_oauth_flow(oauth_provider_facebook));
    }
    if (config.flows.twitter.enabled) {
        express_routes(app, make_oauth_flow(oauth_provider_twitter));
    }
    if (config.flows.discord.enabled) {
        express_routes(app, make_oauth_flow(oauth_provider_discord));
    }
    if (config.flows.password.enabled) {
        express_routes(app, require('./routes/password'));
    }
    express_routes(app, require('./routes/account'));
    express_routes(app, require('./routes/confirm'));
    express_routes(app, require('./routes/profile'));
    express_routes(app, require('./routes/sessions'));
    express_routes(app, require('./routes/email_remove'));
    if (config.personal_access_tokens.enabled) {
        express_routes(app, require('./routes/personal_access_tokens'));
    }
    if (config.mailer.enabled) {
        express_routes(app, require('./routes/email_add'));
        express_routes(app, require('./routes/email_change'));
        express_routes(app, require('./routes/email_verify'));
    }

    const protected_spa_pages = new Set([
        config.pages.profile,
        config.pages.confirm,
        config.pages.email_change_request,
        config.pages.sessions,
        config.pages.personal_access_tokens,
        config.pages.sign_out,
    ]);
    const signed_in_redirect_spa_pages = new Set([
        config.pages.sign_in,
        config.pages.sign_up,
    ]);

    for (const key in config.pages) {
        const path = config.pages[key];
        app.get(path, async function (req, res) {
            if (protected_spa_pages.has(path) && !req.session?.user_id) {
                als.logger.write(`[auth_go_to_login] GET ${path}`);
                return res.redirect(urlmod(config.pages.sign_in, {return: req.originalUrl}));
            }
            if (signed_in_redirect_spa_pages.has(path) && req.session?.user_id) {
                als.logger.write(`[auth_go_to_profile] GET ${path}`);
                return res.redirect(config.pages.profile);
            }

            // Read on every request, so a theme's edit shows at once. A page
            // removed while running, or turned into a link that leads out of
            // the folder, is the operator's to mend: the visitor reads "An
            // error occurred [req_…]", the log and Sentry name the file.
            const is_outside = await is_file_outside_folder(SPA_FILE, PAGES_DIR);
            if (is_outside || !await fs_exists(SPA_FILE)) {
                throw new Error(`The page folder's spa.html is gone, or leads out of the folder: ${SPA_FILE} (a theme replaces the folder whole: docs/themes.md)`);
            }
            res.sendFile(SPA_FILE);
        });
    }

    for (const layer of app.router.stack) {
        if (layer.route?.methods.get) {
            route_paths.add(route_path_key(layer.route.path));
        }
    }

    app.use(clean_headers);
    app.use(sign_in_required);
    // Authwall owns the server 'upgrade' event itself (see app.setup_server
    // below), so it authenticates a WebSocket before proxy.ws() forwards it.
    const proxy = httpxy.createProxyServer({
        target: proxy_target(config.upstream.url),
    });
    // The proxy's own pool of upstream sockets, with no cap (AW-122): the
    // library's shared pool holds 256, and 256 requests that never finish
    // their body, on a public path, held every one while the rest waited.
    // A WebSocket upgrade takes no pooled socket, so proxy.ws() keeps none.
    const upstream_agent = upstream_agent_from_url(config.upstream.url);
    proxy.on('proxyReq', function (proxy_req, req, res) {
        res.on('error', ignore_socket_error);
        // httpxy (http-proxy-middleware >= 4) pipes the client body only
        // after the upstream socket connects, and Node holds the request
        // line + headers back until the first write. Send them now so the
        // upstream sees the request as soon as the socket is up. This also
        // avoids a deadlock with socket-level interceptors (nock/msw wait
        // for the headers before they let the socket "connect").
        proxy_req.flushHeaders();
    });
    // httpxy adds its own 'response' and 'upgrade' listeners, which write the
    // answer to the client, right after proxyReqWs: these come first.
    proxy.on('proxyReqWs', function (proxy_req, req, socket) {
        socket.on('error', ignore_socket_error);
        proxy_req.on('response', v => upstream_answer_session_cookie_drop(v, req));
        // A WebSocket has no use for a half-closed connection: when either side
        // ends or goes away, both close, so no upstream connection is left open.
        proxy_req.on('upgrade', function (proxy_res, proxy_socket) {
            upstream_answer_session_cookie_drop(proxy_res, req);
            for (const event of ['end', 'close']) {
                socket.once(event, () => proxy_socket.destroy());
                proxy_socket.once(event, () => socket.destroy());
            }
        });
    });
    // The app behind did not answer, cut its answer, or dropped a WebSocket.
    // res is a `Socket` for WS upgrade errors and a `ServerResponse` for HTTP errors.
    proxy.on('error', function (error, req, res) {
        error_handler(new BadGateway('Upstream service unavailable', error), req, res);
    });
    // httpxy emits proxyRes before it copies the answer's headers to the client.
    proxy.on('proxyRes', function (proxy_res, req, res) {
        upstream_answer_session_cookie_drop(proxy_res, req);
        upstream_answer_connection_headers_drop(proxy_res);
        // The client went away before the upstream finished: stop reading it.
        res.on('close', function () {
            if (!res.writableEnded) {
                proxy_res.destroy();
            }
        });
    });
    proxy.on('open', function (proxy_socket) {
        proxy_socket.on('error', ignore_socket_error);
    });
    proxy.on('close', function (req, proxy_socket) {
        proxy_socket.on('error', ignore_socket_error);
    });
    app.use(function (req, res, next) {
        const {pathname} = new URL(req.url, 'http://0.0.0.0');
        if (pathname === '/auth' || pathname.startsWith('/auth/')) {
            next();
            return;
        }
        const forwarded = {ip: req.ip, proto: req.protocol, host: req.host};
        const user_uid = is_public_path(target_path(req.originalUrl)) ? null : authenticated_user_uid(req);
        upstream_headers_set(req.headers, forwarded, user_uid);
        // The 'error' handler answers or destroys the response; next() would answer twice (AW-76).
        proxy.web(req, res, {agent: upstream_agent}).catch(function (error) {
            proxy.emit('error', error, req, res);
        });
    });

    if (config.websockets.enabled) {
        const handle_ws_upgrade = make_ws_upgrade_handler(proxy, bearer_miss_limiter, trust_proxy, ws_lease);
        app.setup_server = function (server) {
            server.on('upgrade', handle_ws_upgrade);
        };
    }

    app.use(error_handler);

    return app;
}

// The one place an error ends: it is logged, sent to Sentry, and answered.
async function error_handler(error, req, res, next)
{
    try {
        const details = {
            status: error.response?.status,
            body: error.response?.data,
            headers: error.response?.headers,
            stack: error.stack,
            cause: error.cause?.stack,
            url: urlxxx(req.url),
            originalUrl: urlxxx(req.originalUrl),
        };
        als.logger.write(`[error_handler] ⚠️ ${JSON.stringify(details)}`);
    }
    catch (error2) {
        als.logger.write(`[error_handler] ⚠️ ${JSON.stringify(error.stack).slice(1, -1)} url=${urlxxx(req.url)} originalUrl=${urlxxx(req.originalUrl)}`);
    }

    report_to_sentry(error);

    // Express knows an error handler by its four parameters; `next` is never
    // called, for Express's own handler prints the error's stack, file paths
    // and SQL to the client unless NODE_ENV=production.
    try {
        if (error instanceof EmailNotAuthorized) {
            await insert_email_not_authorized_event(req, error);
        }

        // A WebSocket's upgrade is answered on its socket: its status line
        // while nothing is written to it yet, then the connection is closed.
        if (typeof res.status !== 'function') {
            const status = (error instanceof HttpError) ? error.status : 500;
            if (!res.destroyed && (res.bytesWritten === 0)) {
                res.write(`HTTP/1.1 ${status} ${http.STATUS_CODES[status]}\r\nConnection: close\r\n\r\n`);
            }
            res.destroy();
            return;
        }

        // A refusal no page shows (a script's token, a request turned away
        // before its session) is the answer itself: its status, and its
        // sentence as text. The session is not read, for the refusal may be
        // that it cannot be (a cookie sent twice).
        if ((error instanceof HttpError) && !is_page_request(req)) {
            // An answer already started or cut takes no status: the
            // connection is closed (AW-76).
            if (res.headersSent || res.destroyed) {
                res.destroy();
                return;
            }
            res.status(error.status).type('text').send(error.message);
            return;
        }

        if (req.session) {
            if (error instanceof UserFriendlyError) {
                req.session.error = error.message;
            }
            else {
                req.session.error = `An error occurred [${req.uid}]`;
            }
            // MySQL 8.0 accessed over http://172.17.0.1:30600 required this
            await save_session(req);
        }

        const path = urlparts(req.url).path;
        const target = req.session?.user_id ? config.pages.profile : config.pages.sign_in;

        if (req.url === req.originalUrl && path !== config.pages.sign_in && path !== target) {
            // Keep authenticated users inside the signed-in flow after route errors,
            // e.g. a failed OAuth connect attempt that started from /auth/profile.
            res.redirect(target);
        }
        else if (req.method === 'GET' && req.url === req.originalUrl) {
            // The page a failing GET would be sent to is this one: a redirect
            // would loop, so the error is answered here.
            send_server_error(req, res);
        }
        else {
            res.redirect(req.url);
        }
    }
    catch (error) {
        // The answer failed too, the session's save on a database gone, say.
        als.logger.write(`[error_handler_failed] ⚠️ ${JSON.stringify({stack: error.stack, url: urlxxx(req.url)})}`);
        report_to_sentry(error);
        send_server_error(req, res);
    }
}

// A page of Authwall shows a refusal's sentence from the session, after a
// redirect: a request under /auth, in a session, with no personal access
// token.
function is_page_request(req)
{
    if (!req.session || personal_access_token_from_authorization(req.headers.authorization)) {
        return false;
    }
    const path = target_path(req.originalUrl);
    return (path === '/auth') || Boolean(path?.startsWith('/auth/'));
}

// The answer when nothing better can be sent: the request's uid, to find it
// in the log, and no word of the error. Once the headers are out, only the
// connection can be closed, as Express does.
function send_server_error(req, res)
{
    if (res.headersSent) {
        res.destroy();
        return;
    }
    res.status(500).type('text').send(req.uid ? `An error occurred [${req.uid}]` : 'An error occurred');
}

async function insert_email_not_authorized_event(req, error)
{
    await insert_auth_event({
        req,
        event_type: const_auth_event.change_me_email_not_authorized,
        event_status: const_auth_event_status.failure,
        custom: {
            reason: 'email_not_authorized',
            error: error.message,
        },
    });
}

async function sign_in_required(req, res, next)
{
    try {
        const user_id = authenticated_user_id(req);
        const path = target_path(req.originalUrl);

        if (is_public_path(path) || (!user_id && is_optional_auth_path(path))) {
            next();
            return;
        }

        if (!user_id) {
            als.logger.write(`[auth_go_to_login] ${req.method} ${req.path}`);
            return res.redirect(urlmod('/auth/sign-in', {return: req.originalUrl}));
        }

        // A session the access rules came to refuse stays stored and is sent
        // to sign in, where /auth/status names the reason (AW-80); a token
        // never gets here.
        if (await account_access_refusal(user_id)) {
            als.logger.write(`[auth_refused_by_access_rules] ${req.method} ${req.path}`);
            return res.redirect(urlmod('/auth/sign-in', {return: req.originalUrl}));
        }

        // Bearer-authenticated requests have email verification enforced earlier,
        // in personal_access_token_auth (with a 403). Redirecting an API client to
        // a browser verify-email page wouldn't make sense.
        if (!req.auth?.personal_access_token_uid && await email_verification_required(req)) {
            als.logger.write(`[auth_go_to_email_verify] ${req.method} ${req.path}`);
            req.session.error = 'Email verification required';
            await save_session(req);
            return res.redirect(urlmod(config.pages.email_verify_request, {return: req.originalUrl}));
        }

        als.logger.write(`[auth_next] ${req.method} ${req.path}`);
        next();
    }
    catch (error) {
        next(error);
    }
}

// With personal access tokens off, a token of Authwall's own form is still
// Authwall's: it is answered 401, as a WebSocket answers it, and never
// reaches the app. Any other Authorization is the app's.
function personal_access_token_refuse(req, res, next)
{
    if (personal_access_token_from_authorization(req.headers.authorization)) {
        next(new Unauthorized('Personal access tokens are disabled'));
        return;
    }
    next();
}

function make_personal_access_token_auth(bearer_miss_limiter)
{
    return async function personal_access_token_auth(req, res, next) {
        try {
            // Any other Authorization, the app's own bearer token too, is the
            // app's: it reaches the app untouched and counts as no miss.
            const token = personal_access_token_from_authorization(req.headers.authorization);
            if (!token) {
                next();
                return;
            }

            if (bearer_miss_limiter.is_blocked(req.ip)) {
                res.set('Retry-After', String(bearer_miss_limiter.retry_after_seconds(req.ip)));
                throw new TooManyAttempts('Too many failed authentication attempts, please try again later');
            }

            const result = await authenticate_personal_access_token({
                token,
                ip: req.ip,
                ua: req.headers['user-agent'],
            });

            if (result.kind === 'invalid') {
                bearer_miss_limiter.record_failure(req.ip);
                throw new Unauthorized('Invalid personal access token');
            }

            if (result.kind === 'unverified_email') {
                // 403 (not 401) because the credential is valid — the user is just not authorized to use it yet.
                // Not counted as a miss either: the credential matched, the owner is just unverified.
                throw new Forbidden('Email verification required');
            }
            if (result.kind === 'refused') {
                // The token is kept, and works again once the rule is lifted (AW-80).
                throw new Forbidden(result.error);
            }

            req.auth = {
                user_id: result.user_id,
                user_uid: result.user_uid,
                personal_access_token_uid: result.personal_access_token_uid,
            };
            delete req.headers.authorization;
            next();
        }
        catch (error) {
            next(error);
        }
    };
}

function authenticated_user_id(req)
{
    return req.auth?.user_id ?? req.session?.user_id ?? null;
}

function authenticated_user_uid(req)
{
    return req.auth?.user_uid ?? req.session?.user_uid ?? null;
}

function make_ws_upgrade_handler(proxy, bearer_miss_limiter, trust_proxy, ws_lease)
{
    return async function handle_ws_upgrade(req, socket, head) {
        // Node drops its own listener once a socket is upgraded; a client reset
        // during the awaits below must not end the process (AW-30).
        socket.on('error', ignore_socket_error);

        // Same resolution Express applies to req.ip, so the bearer limiter
        // keys on the real client, not the proxy in front of every upgrade.
        const ip = proxyaddr(req, trust_proxy);

        try {
            if (!is_origin_form(req.url)) {
                throw new BadRequest();
            }

            const {pathname} = new URL(req.url, 'http://localhost');

            if (pathname === '/auth' || pathname.startsWith('/auth/')) {
                throw new WebSocketNotFound();
            }

            const auth = await authenticate_ws_upgrade(req, ip, bearer_miss_limiter);
            if (!auth.user_uid) {
                als.logger.write(`[ws_upgrade_reject] reason=${auth.reason} ${auth.details} url=${JSON.stringify(urlxxx(req.url))} ip=${ip}`);
                throw new Unauthorized();
            }

            for (const name of Object.keys(req.headers)) {
                if (is_inbound_identity_header(name)) {
                    delete req.headers[name];
                }
            }
            // Authwall's token stays with Authwall; the app's own Authorization goes on.
            if (auth.credential.pat_uid) {
                delete req.headers.authorization;
            }

            ws_lease.add(socket, auth.credential);
            const forwarded = {
                ip,
                proto: trusted_forwarded_value(req, 'x-forwarded-proto', trust_proxy) ?? (req.socket.encrypted ? 'https' : 'http'),
                host: trusted_forwarded_value(req, 'x-forwarded-host', trust_proxy) ?? req.headers.host,
            };
            upstream_headers_set(req.headers, forwarded, auth.user_uid);
            als.logger.write(`[ws_upgrade] user_uid=${auth.user_uid} ${auth.details} url=${JSON.stringify(urlxxx(req.url))}`);
            proxy.ws(req, socket, {}, head).catch(function (error) {
                proxy.emit('error', error, req, socket);
            });
        }
        catch (error) {
            await error_handler(error, req, socket);
        }
    };
}

// The upgraded sockets of one app and the credential each came in with. A check
// destroys every socket whose session or token is gone; checks asked for while
// one runs coalesce into one more. The lease timer runs only while sockets are open.
function make_ws_lease(interval_ms)
{
    const entries = new Map();
    let timer = null;
    let running = false;
    let again = false;

    return {add, check};

    function add(socket, credential) {
        entries.set(socket, credential);
        socket.once('close', function () {
            entries.delete(socket);
            if (!entries.size && timer) {
                clearInterval(timer);
                timer = null;
            }
        });
        if (!timer) {
            timer = setInterval(check, interval_ms);
            timer.unref();
        }
    }

    function check() {
        if (!entries.size) {
            return;
        }
        if (running) {
            again = true;
            return;
        }
        running = true;
        check_now().catch(function (error) {
            als.logger.write(`[ws_lease_error] ⚠️ ${error.message}`);
        }).finally(function () {
            running = false;
            if (again) {
                again = false;
                check();
            }
        });
    }

    // A socket lives while its credential does and its account may still
    // pass, as the upgrade decided: verified when confirmation is required
    // (AW-97), admitted by the access rules (AW-80).
    async function check_now() {
        const now = new Date();
        const list = Array.from(entries);
        const user_by_credential = new Map();
        const session_uids = Array.from(new Set(list.map(v => v[1].session_uid).filter(Boolean)));
        for (const uids of chunks(session_uids, 500)) {
            const rows = await db('sessions').whereIn('uid', uids).where('expires_at', '>', now)
                .where('created_at', '>', new Date(now.getTime() - config.cookie.max_age_days*86400000)).select('uid', 'user_id');
            for (const row of rows) {
                user_by_credential.set(`session:${row.uid}`, row.user_id);
            }
        }
        const pat_uids = Array.from(new Set(list.map(v => v[1].pat_uid).filter(Boolean)));
        for (const uids of chunks(pat_uids, 500)) {
            const rows = await db('personal_access_tokens').whereIn('uid', uids).whereNull('revoked_at')
                .where(v => v.whereNull('expires_at').orWhere('expires_at', '>', now)).select('uid', 'user_id');
            for (const row of rows) {
                user_by_credential.set(`pat:${row.uid}`, row.user_id);
            }
        }
        const admitted = await lease_admitted_users(new Set(user_by_credential.values()));
        for (const [socket, credential] of list) {
            const key = credential.session_uid ? `session:${credential.session_uid}` : `pat:${credential.pat_uid}`;
            if (!admitted.has(user_by_credential.get(key))) {
                socket.destroy();
            }
        }
    }
}

// The accounts among these whose sockets may stay open.
async function lease_admitted_users(user_ids)
{
    let verified = null;
    if (config.confirm_email.required) {
        verified = new Set();
        for (const ids of chunks(Array.from(user_ids), 500)) {
            const rows = await db('user_identities').whereIn('user_id', ids).where({type: const_user_identity.email}).whereNotNull('verified_at').distinct('user_id');
            for (const row of rows) {
                verified.add(row.user_id);
            }
        }
    }
    // Each account's identities, read in batches, for the answer
    // account_access_refusal gives one account at a time (AW-106).
    const identities_by_user = new Map(Array.from(user_ids, v => [v, []]));
    if (has_email_access_rules()) {
        for (const ids of chunks(Array.from(user_ids), 500)) {
            const rows = await db('user_identities').whereIn('user_id', ids).select('user_id', 'type', 'value_normalized', 'verified_at', 'provider_emails', 'provider_unconfirmed_emails');
            for (const row of rows) {
                identities_by_user.get(row.user_id).push(row);
            }
        }
    }
    const out = new Set();
    for (const user_id of user_ids) {
        if (((verified === null) || verified.has(user_id)) && !await access_refusal_from_identities(identities_by_user.get(user_id))) {
            out.add(user_id);
        }
    }
    return out;
}

function chunks(items, size)
{
    const out = [];
    for (let i = 0; i < items.length; i += size) {
        out.push(items.slice(i, i + size));
    }
    return out;
}

// http.request takes an IPv6 host without its brackets, and `::` is no
// destination, so it stands for loopback, as http-proxy-middleware had it.
function proxy_target(url)
{
    const target = new URL(url);
    if (!(target.hostname.startsWith('[') && target.hostname.endsWith(']'))) {
        return url;
    }
    const hostname = target.hostname.slice(1, -1);
    return {
        hostname: (hostname === '::') ? '::1' : hostname,
        auth: (target.username || target.password) ? `${target.username}:${target.password}` : undefined,
        pathname: target.pathname,
        port: target.port,
        protocol: target.protocol,
        search: target.search,
    };
}

// A path as the router matches a route: in any case, with a trailing slash
// or without.
function route_path_key(path)
{
    return path.toLowerCase().replace(/\/+$/, '');
}

// A socket 'error' with no listener would crash the process; the request it
// belonged to is already answered or gone.
function ignore_socket_error()
{
}

// The agent of Authwall's connections to the app, of the url's scheme. A
// write the app refused (EPIPE, ECONNRESET), having answered and closed, is
// taken as done: the connection stays, and its next read takes in the answer
// the app sent before it closed, which httpxy passes on and then sends no
// more of the body (drainAfterEarlyResponse). Node ends a connection at a
// refused write, with the answer unread in it: the person got 502 for the
// app's 413 to an upload it had not read. An app that closed without an
// answer is still a 502: that next read finds the connection closed.
function upstream_agent_from_url(url)
{
    const out = new (url.startsWith('https:') ? https : http).Agent({keepAlive: true, maxFreeSockets: 64});
    const create_connection = out.createConnection;
    out.createConnection = function (options, done) {
        const socket = create_connection.call(out, options, done);
        const write = socket._write;
        const writev = socket._writev;
        socket._write = function (chunk, encoding, next) {
            write.call(socket, chunk, encoding, v => next(is_refused_write(v) ? null : v));
        };
        socket._writev = function (chunks, next) {
            writev.call(socket, chunks, v => next(is_refused_write(v) ? null : v));
        };
        return socket;
    };
    return out;
}

// True for the error of a write into a connection the other end has closed.
function is_refused_write(error)
{
    return (error?.code === 'EPIPE') || (error?.code === 'ECONNRESET');
}

// Every header rule is applied to the request's own headers before the proxy
// is called, never in a proxy event: httpxy skips proxyReq for a request that
// carries Expect, and on an upgrade proxyReqWs comes once the headers are sent
// (AW-118, AW-121). Expect is Node's to answer, never the upstream's.
function upstream_headers_set(headers, forwarded, user_uid)
{
    delete headers.expect;
    if (config.upstream.mode === 'direct') {
        header_set(headers, 'host', host_from_upstream_url(config.upstream.url));
    }
    set_forwarded_headers(headers, forwarded.ip, forwarded.proto, forwarded.host);
    header_set(headers, LOOP_HEADER, LOOP_TOKEN);
    strip_authwall_cookies(headers);
    if (user_uid) {
        header_set(headers, 'X-Auth-User', user_uid);
    }
    for (const header of config.upstream.set_headers) {
        header_set(headers, header.name, header.value);
    }
    for (const name of config.upstream.unset_headers) {
        header_unset(headers, name);
    }
}

// Direct mode sends the upstream its own host, as if the request had come
// straight to it; "::" is reached as "::1", as proxy_target does.
function host_from_upstream_url(upstream_url)
{
    const url = new URL(upstream_url);
    if (url.hostname === '[::]') {
        url.hostname = '[::1]';
    }
    return url.host;
}

// Node gives the request's header names in lowercase; a header Authwall sets
// keeps its own spelling, and replaces the one of any case or spelling.
function header_set(headers, name, value)
{
    header_unset(headers, name);
    headers[name] = value;
}

// A header goes in every spelling the upstream reads as it: underscores read
// as dashes, as for the identity and the forwarded headers. PHP and Apache
// fold Remote_User onto Remote-User (AW-83).
function header_unset(headers, name)
{
    const folded = name.toLowerCase().replace(/_/g, '-');
    for (const key of Object.keys(headers)) {
        if (key.toLowerCase().replace(/_/g, '-') === folded) {
            delete headers[key];
        }
    }
}

// The client's own X-Forwarded-* and the other forwarded headers never reach
// the upstream; in proxy mode Authwall sets X-Forwarded-* from the request it
// resolved (AW-20). Underscores read as dashes, as for the identity headers:
// PHP and Apache fold X_Forwarded_For onto X-Forwarded-For (AW-83).
function set_forwarded_headers(headers, ip, proto, host)
{
    for (const name of Object.keys(headers)) {
        const folded = name.toLowerCase().replace(/_/g, '-');
        if (folded.startsWith('x-forwarded-') || FORWARDED_HEADERS.has(folded)) {
            delete headers[name];
        }
    }
    if (config.upstream.mode !== 'proxy') {
        return;
    }
    if (ip) {
        headers['X-Forwarded-For'] = ip;
    }
    headers['X-Forwarded-Proto'] = proto;
    if (host) {
        headers['X-Forwarded-Host'] = host;
        headers['X-Forwarded-Port'] = /:(\d+)$/.exec(host)?.[1] ?? (proto === 'https' ? '443' : '80');
    }
}

// The upstream never sees Authwall's session cookie (AW-19): neither
// authwall.sid nor a connect.sid that Authwall signed before the rename. A
// connect.sid of the upstream's own, which Authwall did not sign, passes.
function strip_authwall_cookies(headers)
{
    const cookie = headers.cookie;
    if (!cookie) {
        return;
    }
    const kept = String(cookie).split(';').filter(function (part) {
        const index = part.indexOf('=');
        const name = part.slice(0, (index === -1) ? undefined : index).trim();
        if (name === const_cookie.session) {
            return false;
        }
        if (name === const_cookie.legacy_session) {
            return !signed_by_authwall(part.slice(index + 1).trim());
        }
        return part.trim() !== '';
    });
    if (kept.length) {
        headers.cookie = kept.map(v => v.trim()).join('; ');
    }
    else {
        delete headers.cookie;
    }
}

function signed_by_authwall(value)
{
    let decoded;
    try {
        decoded = decodeURIComponent(value);
    }
    catch (error) {
        return false;
    }
    return decoded.startsWith('s:') && (cookie_signature.unsign(decoded.slice(2), config.secrets.express_session) !== false);
}

// The headers of the app's own connection to Authwall stay with it and never
// reach the person (RFC 9110, 7.6.1): Connection, Proxy-Connection,
// Keep-Alive and each header Connection names. The app's `Connection: close`
// closed the person's connection: an app that refused an upload at once (a
// 413 before reading it) had the person's connection shut while the upload
// still arrived, and Safari showed "Load failed" for the answer. httpxy
// then keeps the person's connection as their own request asks, and Node
// reads and drops the rest of the upload, for at most its requestTimeout.
function upstream_answer_connection_headers_drop(proxy_res)
{
    const names = new Set(['connection', 'proxy-connection', 'keep-alive']);
    for (const header of ['connection', 'proxy-connection']) {
        for (const token of String(proxy_res.headers[header] ?? '').split(',')) {
            names.add(token.trim().toLowerCase());
        }
    }
    for (const name of names) {
        delete proxy_res.headers[name];
    }
}

// The upstream's answer never sets Authwall's session cookie, the other half
// of AW-19: one Set-Cookie of an app page would hand the browser another
// session, or none. Every spelling the browser sends back as authwall.sid
// goes, whatever its Path or Domain; every other cookie of the app passes.
function upstream_answer_session_cookie_drop(proxy_res, req)
{
    const set_cookies = proxy_res.headers['set-cookie'];
    if (!set_cookies) {
        return;
    }
    const kept = set_cookies.filter(v => cookie_name_from_set_cookie(v) !== const_cookie.session);
    if (kept.length === set_cookies.length) {
        return;
    }
    if (kept.length) {
        proxy_res.headers['set-cookie'] = kept;
    }
    else {
        delete proxy_res.headers['set-cookie'];
    }
    const path = String(req.url).split('?')[0];
    als.logger.write(`[upstream_session_cookie_dropped] ⚠️ status=${proxy_res.statusCode} path=${log_value_from_string(path)} dropped=${set_cookies.length - kept.length}`);
}

// The first value of a forwarded header, when the peer is a trusted proxy:
// what Express's req.protocol and req.host read on the HTTP path.
function trusted_forwarded_value(req, name, trust_proxy)
{
    const value = req.headers[name];
    if (!value || !trust_proxy(req.socket.remoteAddress, 0)) {
        return null;
    }
    return String(value).split(',')[0].trim();
}

// WebSocket upgrades authenticate either with Authorization: Bearer personal
// access tokens or with a signed same-origin browser session cookie. Any
// other Authorization, the app's own bearer token or another scheme, is the
// app's: the session decides, as on HTTP.
async function authenticate_ws_upgrade(req, ip, bearer_miss_limiter)
{
    const token = personal_access_token_from_authorization(req.headers.authorization);
    if (!token) {
        return authenticate_ws_session(req);
    }

    if (!config.personal_access_tokens.enabled) {
        return ws_auth_reject('personal_access_tokens_disabled', req);
    }

    if (bearer_miss_limiter.is_blocked(ip)) {
        return ws_auth_reject('bearer_rate_limited', req);
    }

    const result = await authenticate_personal_access_token({
        token,
        ip,
        ua: req.headers['user-agent'],
    });

    if (result.kind === 'invalid') {
        bearer_miss_limiter.record_failure(ip);
        return ws_auth_reject('invalid_bearer_token', req);
    }
    if (result.kind === 'unverified_email') {
        return ws_auth_reject('bearer_email_unverified', req);
    }
    if (result.kind === 'refused') {
        return ws_auth_reject('bearer_refused_by_access_rules', req);
    }

    return {
        user_uid: result.user_uid,
        credential: {pat_uid: result.personal_access_token_uid},
        reason: null,
        details: ws_auth_details(req, result.user_uid, 'bearer'),
    };
}

async function authenticate_ws_session(req)
{
    const cookie = ws_session_cookie(req.headers.cookie);
    if (!cookie.uid) {
        return ws_auth_reject(cookie.reason, req);
    }

    const origin_rejection = ws_origin_rejection(req);
    if (origin_rejection) {
        return ws_auth_reject(origin_rejection.reason, req, origin_rejection.details);
    }

    // As the session store reads it: never past its deadline (AW-29).
    const now = new Date();
    const max_age_ms = config.cookie.max_age_days*86400000;
    const session = await db('sessions')
        .where({uid: cookie.uid})
        .where('expires_at', '>', now)
        .where('created_at', '>', new Date(now.getTime() - max_age_ms))
        .first();
    if (!session?.user_id || !session.user_uid) {
        return ws_auth_reject('session_not_found', req);
    }

    let custom;
    try {
        custom = JSON.parse(session.custom);
    }
    catch (error) {
        return ws_auth_reject('invalid_session_data', req);
    }

    // The snapshot is a shortcut for a verified session; the account's
    // addresses decide, as they do over HTTP, and heal it (M-03).
    if (config.confirm_email.required && !custom.email_verified_at) {
        const {email, email_verified_at} = await session_email_verification(session.user_id);
        if (!email_verified_at) {
            return ws_auth_reject('session_email_unverified', req);
        }
        custom = {...custom, email, email_verified_at};
    }
    if (await account_access_refusal(session.user_id)) {
        return ws_auth_reject('session_refused_by_access_rules', req);
    }

    await db('sessions').where({id: session.id}).update({
        custom: JSON.stringify(custom),
        expires_at: new Date(Math.min(now.getTime() + max_age_ms, new Date(session.created_at).getTime() + max_age_ms)),
        last_seen_at: now,
    });

    return {
        user_uid: session.user_uid,
        credential: {session_uid: session.uid},
        reason: null,
        details: ws_auth_details(req, session.user_uid, 'session'),
    };
}

function ws_auth_reject(reason, req, details = '')
{
    return {
        user_uid: null,
        reason,
        details: [ws_auth_details(req, null, null), details].filter(Boolean).join(' '),
    };
}

function ws_auth_details(req, auth_user_uid, auth_kind)
{
    let requested_user = null;
    try {
        requested_user = new URL(req.url, 'http://localhost').searchParams.get('user');
    }
    catch (error) {
    }

    const details = [
        `cookie=${ws_cookie_summary(req.headers.cookie)}`,
        `requested_user=${requested_user ? JSON.stringify(requested_user) : 'missing'}`,
        `auth_user=${auth_user_uid || 'missing'}`,
        `auth=${auth_kind || 'missing'}`,
    ];
    if (!req.headers.origin) {
        details.push('origin=missing');
    }

    return details.join(' ');
}

function ws_cookie_summary(cookie_header)
{
    if (!cookie_header) {
        return 'missing';
    }

    const value = cookie_value(cookie_header, const_cookie.session);
    if (!value) {
        return 'session_cookie_missing';
    }

    let decoded;
    try {
        decoded = decodeURIComponent(value);
    }
    catch (error) {
        return 'session_cookie_bad_encoding';
    }

    if (!decoded.startsWith('s:')) {
        return 'session_cookie_unsigned';
    }

    if (!decoded.slice(2).includes('.')) {
        return 'session_cookie_malformed';
    }

    return 'session_cookie_present';
}

function ws_session_cookie(cookie_header)
{
    if (!cookie_header) {
        return {uid: null, reason: 'missing_session_cookie'};
    }

    // Decided by neither copy, as over HTTP: a handshake cannot be sent
    // back, so it is refused; the next page opened erases the stray one.
    if (session_cookie_count(cookie_header) > 1) {
        return {uid: null, reason: 'session_cookie_twice'};
    }

    const value = cookie_value(cookie_header, const_cookie.session);
    if (!value) {
        return {uid: null, reason: 'session_cookie_missing'};
    }

    let decoded;
    try {
        decoded = decodeURIComponent(value);
    }
    catch (error) {
        return {uid: null, reason: 'session_cookie_bad_encoding'};
    }

    if (!decoded.startsWith('s:')) {
        return {uid: null, reason: 'session_cookie_unsigned'};
    }

    if (!decoded.slice(2).includes('.')) {
        return {uid: null, reason: 'session_cookie_malformed'};
    }

    const uid = cookie_signature.unsign(decoded.slice(2), config.secrets.express_session);
    if (!uid) {
        return {uid: null, reason: 'session_cookie_bad_signature'};
    }

    return {uid, reason: null};
}

function ws_origin_rejection(req)
{
    const origin = req.headers.origin;
    if (!origin) {
        return {reason: 'missing_origin_header', details: ''};
    }

    let parsed_origin;
    try {
        parsed_origin = new URL(origin).origin;
    }
    catch (error) {
        return {reason: 'invalid_origin_header', details: `origin_value=${JSON.stringify(origin)}`};
    }

    const expected_origin = new URL(config.public_url).origin;
    if (parsed_origin !== expected_origin) {
        return {
            reason: 'origin_mismatch',
            details: `origin_expected=${JSON.stringify(expected_origin)} origin_actual=${JSON.stringify(parsed_origin)}`,
        };
    }

    return null;
}

function cookie_value(cookie_header, name)
{
    for (const part of String(cookie_header).split(';')) {
        const index = part.indexOf('=');
        if (index === -1) {
            continue;
        }
        const key = part.slice(0, index).trim();
        if (key === name) {
            return part.slice(index + 1).trim();
        }
    }

    return null;
}

function security_headers(req, res, next)
{
    res.setHeader('Content-Security-Policy', [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https:",
        "font-src 'self'",
        "connect-src 'self'",
        form_action(),
        "base-uri 'self'",
        "frame-ancestors 'none'",
        "object-src 'none'",
    ].join('; '));
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
}

// A return may land on a subdomain of the public host (redirect.js), and the
// sign-in form posts itself: Chromium checks the redirect it is answered with
// against form-action, so the subdomains are listed there too, on any port,
// as redirect.js takes them (AW-32).
function form_action()
{
    const {protocol, hostname} = new URL(config.public_url);
    return `form-action 'self' ${protocol}//*.${hostname}:*`;
}

function clean_headers(req, res, next)
{
    // https://github.com/chimurai/http-proxy-middleware/issues/472?utm_source=chatgpt.com
    // ⚠️ Beware that headers are proxied too
    // ⚠️ Take special care not to special headers
    // curl http://localhost:3000/foo/bar -H X-Auth-User:foo -H 'Cookie: connect.sid=s%3A7lIgELaKCxNmyCw5iDcFsAUq6-nVQ6o6.LCvDq0niOJtMT75hMUL2sqvssyXC4Ilm99ftI9Fa4BE'
    // curl http://localhost:3000/bypass/foo/bar -H X-Auth-User:foo
    const keys = Object.keys(req.headers);
    for (let i = 0, ii = keys.length; i < ii; ++i) {
        const s = keys[i];
        if (is_inbound_identity_header(s)) {
            delete req.headers[s];
        }
    }
    next();
}

// An inbound header is an identity header when its name, with underscores read
// as dashes, begins with x-auth-. Node lowercases header names but keeps
// underscores, and several upstreams (PHP CGI/FPM, Apache mod_php) fold "_" and
// "-" onto the same variable — so an unstripped "X_Auth_User" would reach the
// app as an X-Auth-User Authwall never set. Both the HTTP proxy and the
// WebSocket upgrade strip on this, so the app only ever sees the value
// Authwall itself sets.
function is_inbound_identity_header(name)
{
    return name.replace(/_/g, '-').startsWith('x-auth-');
}

module.exports = create_app;

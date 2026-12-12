const Sentry = require('@sentry/node');
const http = require('http');
const https = require('https');
const pkg = require('../../package.json');
const urlxxx = require('../helpers/urlxxx');

// Sentry answers in well under a second; a request still open after three
// never will be (a firewall that drops packets, an ingest outage). The SDK
// sets none, and its request stayed open for good: the one sent as the
// process ends kept it alive, and every stop waited for express_run's
// ten-second fallback and exited 1.
const SENTRY_REQUEST_DEADLINE_MS = 3000;

let initialized = false;

function init_sentry(config)
{
    if (!config.sentry.enabled) {
        return false;
    }

    if (initialized || Sentry.isInitialized()) {
        return true;
    }

    const options = {
        dsn: config.sentry.dsn,
        release: `${pkg.name}@${pkg.version}`,
        // v11 collects cookies, bodies, headers and the client IP unless told
        // otherwise; this is the v10 `sendDefaultPii: false` baseline.
        dataCollection: {
            userInfo: false,
            cookies: false,
            httpHeaders: {
                request: {deny: ['forwarded', '-ip', 'remote-', 'via', '-user']},
                response: {deny: ['forwarded', '-ip', 'remote-', 'via', '-user']},
            },
            httpBodies: [],
            urlQueryParams: {deny: ['forwarded', '-ip', 'remote-', 'via', '-user']},
            genAI: {inputs: false, outputs: false},
            databaseQueryData: false,
            queues: false,
            graphQL: {document: false, variables: false},
        },
        beforeSend: sanitize_sentry_event,
        beforeSendSpan: sanitize_sentry_span,
        beforeBreadcrumb: sanitize_sentry_breadcrumb,
        transportOptions: {httpModule: sentry_http_module(config.sentry.dsn)},
        // No request Authwall sends gets the SDK's `sentry-trace` and
        // `baggage`: the app behind, a sign-in provider and the mail
        // service would each read Authwall's version, its Sentry
        // environment and the public key of its DSN.
        tracePropagationTargets: [],
    };

    if (config.sentry.environment) {
        options.environment = config.sentry.environment;
    }
    if (config.sentry.traces_sample_rate != null) {
        options.tracesSampleRate = config.sentry.traces_sample_rate;
    }

    Sentry.init(options);
    initialized = true;
    return true;
}

// At the stop: what is queued is sent, within SENTRY_REQUEST_DEADLINE_MS,
// and nothing after it; left open, the SDK also sent its report of the
// failed send, a second wait.
async function close_sentry()
{
    if (Sentry.isInitialized()) {
        await Sentry.close(SENTRY_REQUEST_DEADLINE_MS);
    }
}

// The http or https module the SDK sends with, each request given
// SENTRY_REQUEST_DEADLINE_MS to be answered
function sentry_http_module(dsn)
{
    const http_module = URL.parse(dsn)?.protocol === 'https:' ? https : http;
    return {
        request: function (options, callback) {
            const req = http_module.request(options, callback);
            req.setTimeout(SENTRY_REQUEST_DEADLINE_MS, () => req.destroy(new Error(`Sentry did not answer in ${SENTRY_REQUEST_DEADLINE_MS}ms`)));
            return req;
        },
    };
}

function sentry_request_context(req, res, next)
{
    if (Sentry.isInitialized()) {
        Sentry.setTag('authwall.req_uid', req.uid);
        Sentry.setUser(req.session?.user_uid ? {id: req.session.user_uid} : null);
    }
    next();
}

// An error error_handler met while answering a request: the request's
// scope, its uid and user, goes with it
function report_to_sentry(error)
{
    if (Sentry.isInitialized()) {
        Sentry.captureException(error);
    }
}

// Every place a URL can appear in an event is a sink for the one-time
// credentials Authwall passes as query parameters: the request url, the
// Referer header (the reset and magic-link pages carry their token in the
// address bar), and the breadcrumbs the SDK records for incoming and outgoing
// HTTP calls (an OAuth token exchange has the provider secret in its query).
function sanitize_sentry_event(event)
{
    if (event.request) {
        event.request.url = urlxxx(event.request.url);
        delete event.request.query_string;
        delete event.request.data;
        delete event.request.cookies;

        if (event.request.headers) {
            for (const key of Object.keys(event.request.headers)) {
                if (is_sensitive_header(key)) {
                    delete event.request.headers[key];
                }
                else if (is_referer_header(key)) {
                    event.request.headers[key] = urlxxx(event.request.headers[key]);
                }
            }
        }
    }
    if (Array.isArray(event.breadcrumbs)) {
        event.breadcrumbs = event.breadcrumbs.map(sanitize_sentry_breadcrumb).filter(Boolean);
    }
    return event;
}

// Spans are streamed one by one in v11 (no transaction event to scrub), and
// carry the incoming and outgoing URLs and the request headers as attributes.
function sanitize_sentry_span(span)
{
    const attributes = span?.attributes;
    if (!attributes || typeof attributes !== 'object') {
        return span;
    }
    for (const key of ['url.full', 'http.url']) {
        if (typeof attributes[key] === 'string') {
            attributes[key] = urlxxx(attributes[key]);
        }
    }
    for (const key of ['url.query', 'http.query']) {
        if (typeof attributes[key] === 'string') {
            attributes[key] = queryxxx(attributes[key]);
        }
    }
    for (const key of Object.keys(attributes)) {
        if (key.startsWith('http.request.header.') && is_referer_header(key.slice('http.request.header.'.length))) {
            attributes[key] = Array.isArray(attributes[key]) ? attributes[key].map(urlxxx) : urlxxx(attributes[key]);
        }
    }
    return span;
}

function sanitize_sentry_breadcrumb(breadcrumb)
{
    if (!breadcrumb || typeof breadcrumb !== 'object') {
        return breadcrumb;
    }
    if (breadcrumb.data && typeof breadcrumb.data === 'object') {
        for (const key of ['url', 'from', 'to']) {
            if (typeof breadcrumb.data[key] === 'string') {
                breadcrumb.data[key] = urlxxx(breadcrumb.data[key]);
            }
        }
        for (const key of ['url.query', 'http.query']) {
            if (typeof breadcrumb.data[key] === 'string') {
                breadcrumb.data[key] = queryxxx(breadcrumb.data[key]);
            }
        }
    }
    if (typeof breadcrumb.message === 'string') {
        breadcrumb.message = urlxxx(breadcrumb.message);
    }
    return breadcrumb;
}

// A query string without its URL: `code=abc` (v11) or `?code=abc` (v10)
function queryxxx(query)
{
    if (!query) {
        return query;
    }
    if (query.startsWith('?')) {
        return urlxxx(query);
    }
    return urlxxx(`?${query}`).slice(1);
}

function is_referer_header(key)
{
    return ['referer', 'referrer'].includes(key.toLowerCase());
}

function is_sensitive_header(key)
{
    return [
        'authorization',
        'cookie',
        'set-cookie',
        'x-csrf-token',
    ].includes(key.toLowerCase());
}

module.exports = {
    close_sentry,
    init_sentry,
    report_to_sentry,
    sentry_request_context,
    sanitize_sentry_event,
    sanitize_sentry_span,
    sanitize_sentry_breadcrumb,
};

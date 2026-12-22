const Sentry = require('@sentry/node');
const diagnostics_channel = require('diagnostics_channel');
const http = require('http');
const https = require('https');
const pkg = require('../../package.json');
const urlxxx = require('../helpers/urlxxx');

// The request headers an error report keeps: the ones the request log
// writes, without the three a gateway adds about the client, which Sentry is
// never told. A list of names to drop missed the address a gateway saw,
// token and all, and would miss the next header an app or a gateway invents
// (AW-100).
const REPORTED_HEADERS = new Set([
    'user-agent',
    'content-type',
    'content-length',
    'referer',
    'origin',
    'host',
]);
// Sentry answers in well under a second; a request still open after three
// never will be (a firewall that drops packets, an ingest outage). The SDK
// sets none, and its request stayed open for good: the one sent as the
// process ends kept it alive, and every stop waited for express_run's
// ten-second fallback and exited 1.
const SENTRY_REQUEST_DEADLINE_MS = 3000;
// `sentry-trace` as a request carries it: the trace, the span that sent
// the request and, last, whether its sender sampled it
const SENTRY_TRACE = /^\s*([0-9a-f]{32})-([0-9a-f]{16})(-[01])?\s*$/;

// The trace headers a request was sent with, while they are cut
const trace_headers_by_request = new WeakMap();
// The servers seen: the first listener of each puts them back
const servers_seen = new WeakSet();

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
    if (config.sentry.traces_sample_rate !== null) {
        options.tracesSampleRate = config.sentry.traces_sample_rate;
    }

    Sentry.init(options);
    // Node's HTTP server announces each request on this channel before it
    // emits it, and the SDK reads the request's headers as it is emitted,
    // ahead of every `request` listener and middleware: the headers are
    // cut here, or too late. The SDK finds the server on the same channel.
    if (config.sentry.traces_sample_rate !== null) {
        diagnostics_channel.subscribe('http.server.request.start', trace_headers_cut);
    }
    initialized = true;
    return true;
}

// Authwall's rate decides which requests are traced, never a request.
// A request names its trace in `sentry-trace` and `baggage`, and beside
// it says whether to trace it: a "sampled" flag, a sample rate, the
// number to hold against the rate. The SDK takes its word, and a
// stranger's requests were traced each time, whatever the rate. It reads
// the two headers as the server emits the request: before that they are
// cut to the trace and its span, and the server's first listener puts
// them back as sent, for the app behind.
// Nothing in it may throw, nor in `trace_headers_restore`: both run
// before Express, where an error meets no handler and ends the process.
function trace_headers_cut({request, server})
{
    if (!servers_seen.has(server)) {
        servers_seen.add(server);
        server.prependListener('request', trace_headers_restore);
    }

    const {'sentry-trace': sentry_trace, baggage} = request.headers;
    if ((sentry_trace === undefined) && (baggage === undefined)) {
        return;
    }

    trace_headers_by_request.set(request, {sentry_trace, baggage});
    const found = SENTRY_TRACE.exec(sentry_trace ?? '');
    delete request.headers['sentry-trace'];
    delete request.headers.baggage;
    if (found) {
        request.headers['sentry-trace'] = `${found[1]}-${found[2]}`;
    }
}

// A server's first listener: the request's trace headers are as it sent
// them again
function trace_headers_restore(request)
{
    const sent = trace_headers_by_request.get(request);
    if (!sent) {
        return;
    }

    if (sent.sentry_trace !== undefined) {
        request.headers['sentry-trace'] = sent.sentry_trace;
    }
    if (sent.baggage !== undefined) {
        request.headers.baggage = sent.baggage;
    }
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
                if (is_referer_header(key)) {
                    event.request.headers[key] = urlxxx(event.request.headers[key]);
                }
                else if (!REPORTED_HEADERS.has(key.toLowerCase())) {
                    delete event.request.headers[key];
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
    // Why a query failed, in the database's own words, which may quote a
    // value; its error says it without (db_from_knexvars.js).
    if (attributes['db.system.name']) {
        delete attributes['sentry.status.message'];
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
        if (!key.startsWith('http.request.header.')) {
            continue;
        }
        const header = key.slice('http.request.header.'.length);
        if (is_referer_header(header)) {
            attributes[key] = Array.isArray(attributes[key]) ? attributes[key].map(urlxxx) : urlxxx(attributes[key]);
        }
        else if (!REPORTED_HEADERS.has(header.toLowerCase())) {
            delete attributes[key];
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

module.exports = {
    close_sentry,
    init_sentry,
    report_to_sentry,
    sentry_request_context,
    sanitize_sentry_event,
    sanitize_sentry_span,
    sanitize_sentry_breadcrumb,
};

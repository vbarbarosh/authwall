const Sentry = require('@sentry/node');
const const_sentry = require('../../helpers/const/const_sentry');
const diagnostics_channel = require('diagnostics_channel');
const http = require('http');
const https = require('https');
const pkg = require('../../../package.json');
const sentry_breadcrumb_sanitize = require('./sentry_breadcrumb_sanitize');
const sentry_event_sanitize = require('./sentry_event_sanitize');
const sentry_span_sanitize = require('./sentry_span_sanitize');

let _is_initialized = false;

// `sentry-trace` as a request carries it: the trace, the span that sent
// the request and, last, whether its sender sampled it
const SENTRY_TRACE = /^\s*([0-9a-f]{32})-([0-9a-f]{16})(-[01])?\s*$/;

// The trace headers a request was sent with, while they are cut
const trace_headers_by_request = new WeakMap();
// The servers seen: the first listener of each puts them back
const servers_seen = new WeakSet();

function sentry_init(config)
{
    if (!config.sentry.enabled) {
        return false;
    }

    if (_is_initialized || Sentry.isInitialized()) {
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
        beforeSend: sentry_event_sanitize,
        beforeSendSpan: sentry_span_sanitize,
        beforeBreadcrumb: sentry_breadcrumb_sanitize,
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
    _is_initialized = true;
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

// The http or https module the SDK sends with, each request given
// const_sentry.request_deadline_ms to be answered
function sentry_http_module(dsn)
{
    const http_module = (URL.parse(dsn)?.protocol === 'https:') ? https : http;
    return {
        request: function (options, callback) {
            const req = http_module.request(options, callback);
            req.setTimeout(const_sentry.request_deadline_ms, () => req.destroy(new Error(`Sentry did not answer in ${const_sentry.request_deadline_ms}ms`)));
            return req;
        },
    };
}

module.exports = sentry_init;

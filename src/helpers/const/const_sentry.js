const const_sentry = {
    // The request headers an error report keeps: the ones the request log
    // writes, without the three a gateway adds about the client, which Sentry
    // is never told. A list of names to drop missed the address a gateway
    // saw, token and all, and would miss the next header an app or a gateway
    // invents (AW-100).
    headers_reported: new Set([
        'user-agent',
        'content-type',
        'content-length',
        'referer',
        'origin',
        'host',
    ]),
    // Sentry answers in well under a second; a request still open after three
    // never will be (a firewall that drops packets, an ingest outage). The SDK
    // sets none, and its request stayed open for good: the one sent as the
    // process ends kept it alive, and every stop waited for express_run's
    // ten-second fallback and exited 1.
    request_deadline_ms: 3000,
};

module.exports = const_sentry;

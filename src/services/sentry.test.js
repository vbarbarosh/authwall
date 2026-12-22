const assert = require('assert');
const {sanitize_sentry_breadcrumb, sanitize_sentry_event, sanitize_sentry_span} = require('./sentry');

describe('sentry', function () {

    it('removes sensitive request data before sending events', function () {
        const event = sanitize_sentry_event({
            request: {
                url: 'https://authwall.test/auth/github/callback?code=abc&state=def&return=/profile',
                query_string: 'code=abc&state=def&return=/profile',
                data: {
                    password: 'secret',
                },
                cookies: {
                    'authwall.sid': 'secret',
                },
                headers: {
                    cookie: 'authwall.sid=secret',
                    authorization: 'Bearer secret',
                    'x-csrf-token': 'secret',
                    'user-agent': 'mocha',
                },
            },
        });

        assert.strictEqual(event.request.url, 'https://authwall.test/auth/github/callback?code=%5BFiltered%5D&state=%5BFiltered%5D&return=%2Fprofile');
        assert.strictEqual(event.request.query_string, undefined);
        assert.strictEqual(event.request.data, undefined);
        assert.strictEqual(event.request.cookies, undefined);
        assert.deepStrictEqual(event.request.headers, {
            'user-agent': 'mocha',
        });
    });

    // Express reports req.url as a relative path, which `new URL(url)` cannot
    // parse — the old sanitizer caught the throw and returned it unredacted,
    // so live tokens reached Sentry on the most common path.
    it('redacts a relative request url', function () {
        const event = sanitize_sentry_event({
            request: {
                url: '/auth/magic-link/confirm?token=cf0bbd31074e5df6',
            },
        });

        assert.strictEqual(event.request.url, '/auth/magic-link/confirm?token=%5BFiltered%5D');
    });

    it('redacts a token inside a return URL (AW-116)', function () {
        const url = '/auth/sign-in?return=%2Fauth%2Femail-verify%2Fconfirm%3Ftoken%3Dcf0bbd31074e5df6';
        const event = sanitize_sentry_event({request: {url, headers: {referer: `https://authwall.test${url}`}}});

        assert.strictEqual(JSON.stringify(event).includes('cf0bbd31074e5df6'), false);
        assert.strictEqual(event.request.url, '/auth/sign-in?return=%2Fauth%2Femail-verify%2Fconfirm%3Ftoken%3D%255BFiltered%255D');
    });

    it('redacts the Referer header instead of dropping it', function () {
        const event = sanitize_sentry_event({
            request: {
                url: '/auth/status',
                headers: {
                    referer: 'https://authwall.test/auth/password-reset/confirm?token=cf0bbd31074e5df6',
                    Referrer: 'https://authwall.test/auth/magic-link/confirm?token=cf0bbd31074e5df6',
                },
            },
        });

        assert.deepStrictEqual(event.request.headers, {
            referer: 'https://authwall.test/auth/password-reset/confirm?token=%5BFiltered%5D',
            Referrer: 'https://authwall.test/auth/magic-link/confirm?token=%5BFiltered%5D',
        });
    });

    // AW-100: a gateway repeats the address it saw in a header of its own,
    // and an app has headers of its own for its keys; no list of names to
    // drop knows them all.
    it('keeps the headers the request log writes, and no other', function () {
        const event = sanitize_sentry_event({
            request: {
                url: '/app/report',
                headers: {
                    'x-original-uri': '/app/report?token=cf0bbd31074e5df6',
                    'x-forwarded-uri': '/app/report?token=cf0bbd31074e5df6',
                    'X-Original-URL': '/app/report?token=cf0bbd31074e5df6',
                    'x-api-key': 'cf0bbd31074e5df6',
                    'x-forwarded-for': '203.0.113.7',
                    'proxy-authorization': 'Basic cf0bbd31074e5df6',
                    'User-Agent': 'mocha',
                    'content-type': 'application/json',
                    'content-length': '2',
                    origin: 'https://authwall.test',
                    host: 'authwall.test',
                },
            },
        });

        assert.deepStrictEqual(event.request.headers, {
            'User-Agent': 'mocha',
            'content-type': 'application/json',
            'content-length': '2',
            origin: 'https://authwall.test',
            host: 'authwall.test',
        });
    });

    it('keeps the same headers of a span, and no other', function () {
        const span = sanitize_sentry_span({
            name: 'GET /app/report',
            attributes: {
                'url.path': '/app/report',
                'http.request.header.x-original-uri': ['/app/report?token=cf0bbd31074e5df6'],
                'http.request.header.x-api-key': ['cf0bbd31074e5df6'],
                'http.request.header.host': ['authwall.test'],
                'http.response.status_code': 200,
            },
        });

        assert.deepStrictEqual(span.attributes, {
            'url.path': '/app/report',
            'http.request.header.host': ['authwall.test'],
            'http.response.status_code': 200,
        });
    });

    // The SDK records every incoming and outgoing HTTP call as a breadcrumb,
    // query string included — a provider token exchange made with GET has
    // the client secret and the authorization code in there.
    it('redacts breadcrumb urls, queries and messages', function () {
        const breadcrumb = sanitize_sentry_breadcrumb({
            category: 'http',
            message: 'GET https://graph.facebook.com/oauth/access_token?client_secret=s3cret&code=abc',
            data: {
                url: 'https://graph.facebook.com/oauth/access_token?client_secret=s3cret&code=abc',
                'http.query': '?client_secret=s3cret&code=abc',
                method: 'GET',
                status_code: 400,
            },
        });

        assert.strictEqual(breadcrumb.data.url, 'https://graph.facebook.com/oauth/access_token?client_secret=%5BFiltered%5D&code=%5BFiltered%5D');
        assert.strictEqual(breadcrumb.data['http.query'], '?client_secret=%5BFiltered%5D&code=%5BFiltered%5D');
        assert.strictEqual(breadcrumb.message, 'GET https://graph.facebook.com/oauth/access_token?client_secret=%5BFiltered%5D&code=%5BFiltered%5D');
        assert.strictEqual(breadcrumb.data.status_code, 400);
    });

    // v11 names the query of an http breadcrumb url.query, without the "?".
    it('redacts a breadcrumb url.query', function () {
        const breadcrumb = sanitize_sentry_breadcrumb({
            category: 'http',
            data: {
                url: 'https://graph.facebook.com/oauth/access_token',
                'url.query': 'client_secret=s3cret&code=abc&grant_type=authorization_code',
            },
        });

        assert.strictEqual(breadcrumb.data['url.query'], 'client_secret=%5BFiltered%5D&code=%5BFiltered%5D&grant_type=%5BFiltered%5D');
    });

    // v11 streams spans instead of sending a transaction event, with the
    // request url, its query and the request headers as attributes.
    it('redacts span urls, queries and the Referer header', function () {
        const span = sanitize_sentry_span({
            name: 'GET /auth/github/callback',
            attributes: {
                'url.full': 'https://authwall.test/auth/github/callback?code=abc&state=def&return=/profile',
                'url.query': 'code=abc&state=def&return=/profile',
                'url.path': '/auth/github/callback',
                'http.request.header.referer': ['https://authwall.test/auth/magic-link/confirm?token=cf0bbd31074e5df6'],
                'http.request.header.user-agent': ['mocha'],
            },
        });

        assert.deepStrictEqual(span.attributes, {
            'url.full': 'https://authwall.test/auth/github/callback?code=%5BFiltered%5D&state=%5BFiltered%5D&return=%2Fprofile',
            'url.query': 'code=%5BFiltered%5D&state=%5BFiltered%5D&return=%2Fprofile',
            'url.path': '/auth/github/callback',
            'http.request.header.referer': ['https://authwall.test/auth/magic-link/confirm?token=%5BFiltered%5D'],
            'http.request.header.user-agent': ['mocha'],
        });
    });

    // MySQL names the value a unique index refused; its error says the same
    // without it (db_from_knexvars.js). What another span says stays.
    it('drops why a query failed from its span, and from no other', function () {
        const query = sanitize_sentry_span({
            name: 'insert `user_identities`',
            attributes: {
                'db.system.name': 'mysql',
                'sentry.status.message': 'Duplicate entry \'email-ann@authwall.test\' for key \'user_identities.uid\'',
            },
        });
        const request = sanitize_sentry_span({
            name: 'POST https://oauth2.googleapis.com/token',
            attributes: {'sentry.status.message': 'connect ECONNREFUSED'},
        });

        assert.deepStrictEqual(query.attributes, {'db.system.name': 'mysql'});
        assert.deepStrictEqual(request.attributes, {'sentry.status.message': 'connect ECONNREFUSED'});
    });

    it('leaves a span without attributes as it is', function () {
        const span = {name: 'select `users`'};

        assert.strictEqual(sanitize_sentry_span(span), span);
    });

    it('redacts breadcrumbs attached to an event', function () {
        const event = sanitize_sentry_event({
            breadcrumbs: [
                {category: 'http', data: {url: '/auth/magic-link/confirm?token=cf0bbd31074e5df6'}},
                {category: 'console', message: 'plain'},
            ],
        });

        assert.strictEqual(event.breadcrumbs[0].data.url, '/auth/magic-link/confirm?token=%5BFiltered%5D');
        assert.strictEqual(event.breadcrumbs[1].message, 'plain');
    });

});

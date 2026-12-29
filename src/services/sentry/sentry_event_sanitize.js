const const_sentry = require('../../helpers/const/const_sentry');
const is_referer_header = require('./is_referer_header');
const sentry_breadcrumb_sanitize = require('./sentry_breadcrumb_sanitize');
const urlxxx = require('../../helpers/urlxxx');

// Every place a URL can appear in an event is a sink for the one-time
// credentials Authwall passes as query parameters: the request url, the
// Referer header (the reset and magic-link pages carry their token in the
// address bar), and the breadcrumbs the SDK records for incoming and outgoing
// HTTP calls (an OAuth token exchange has the provider secret in its query).
function sentry_event_sanitize(event)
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
                else if (!const_sentry.headers_reported.has(key.toLowerCase())) {
                    delete event.request.headers[key];
                }
            }
        }
    }
    if (Array.isArray(event.breadcrumbs)) {
        event.breadcrumbs = event.breadcrumbs.map(sentry_breadcrumb_sanitize).filter(Boolean);
    }
    return event;
}

module.exports = sentry_event_sanitize;

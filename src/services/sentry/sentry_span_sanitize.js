const const_sentry = require('../../helpers/const/const_sentry');
const is_referer_header = require('./is_referer_header');
const queryxxx = require('../../helpers/queryxxx');
const urlxxx = require('../../helpers/urlxxx');

// Spans are streamed one by one in v11 (no transaction event to scrub), and
// carry the incoming and outgoing URLs and the request headers as attributes.
function sentry_span_sanitize(span)
{
    const attributes = span?.attributes;
    if (!attributes || (typeof attributes !== 'object')) {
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
        else if (!const_sentry.headers_reported.has(header.toLowerCase())) {
            delete attributes[key];
        }
    }
    return span;
}

module.exports = sentry_span_sanitize;

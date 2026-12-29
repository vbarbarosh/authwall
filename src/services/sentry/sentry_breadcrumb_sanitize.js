const queryxxx = require('../../helpers/queryxxx');
const urlxxx = require('../../helpers/urlxxx');

function sentry_breadcrumb_sanitize(breadcrumb)
{
    if (!breadcrumb || (typeof breadcrumb !== 'object')) {
        return breadcrumb;
    }
    if (breadcrumb.data && (typeof breadcrumb.data === 'object')) {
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

module.exports = sentry_breadcrumb_sanitize;

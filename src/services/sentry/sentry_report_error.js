const Sentry = require('@sentry/node');

// An error error_handler met while answering a request: the request's
// scope, its uid and user, goes with it
function sentry_report_error(error)
{
    if (Sentry.isInitialized()) {
        Sentry.captureException(error);
    }
}

module.exports = sentry_report_error;

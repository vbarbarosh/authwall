const als = require('../als');
const sentry_report_error = require('../../services/sentry/sentry_report_error');
const urlxxx = require('../urlxxx');

// The one error handler's log line and its Sentry event. error_handler
// gives every error it answers; work that goes on past an error with no
// answer to give (a mail after the page answered, a timer) gives its own.
// Every error's stack is then in an `[error_handler]` line.
function report_error(error, req = null)
{
    try {
        const details = {
            status: error.response?.status,
            body: error.response?.data,
            headers: error.response?.headers,
            stack: error.stack,
            cause: error.cause?.stack,
            url: req ? urlxxx(req.url) : undefined,
            originalUrl: req ? urlxxx(req.originalUrl) : undefined,
        };
        als.logger.write(`[error_handler] ⚠️ ${JSON.stringify(details)}`);
    }
    catch {
        als.logger.write(`[error_handler] ⚠️ ${JSON.stringify(error.stack).slice(1, -1)}${req ? ` url=${urlxxx(req.url)} originalUrl=${urlxxx(req.originalUrl)}` : ''}`);
    }
    sentry_report_error(error);
}

module.exports = report_error;

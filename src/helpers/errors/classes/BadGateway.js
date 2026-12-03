const HttpError = require('./HttpError');

// The app behind, or a sign-in provider, answered wrong or not at all;
// 502, and the sentence the person reads. The error met on the way is its cause, for the log and
// Sentry.
class BadGateway extends HttpError
{
    constructor(message, cause) {
        super(502, message);
        this.cause = cause;
    }
}

module.exports = BadGateway;

const Sentry = require('@sentry/node');
const const_sentry = require('../../helpers/const/const_sentry');

// At the stop: what is queued is sent, within const_sentry.request_deadline_ms,
// and nothing after it; left open, the SDK also sent its report of the
// failed send, a second wait.
async function sentry_close()
{
    if (Sentry.isInitialized()) {
        await Sentry.close(const_sentry.request_deadline_ms);
    }
}

module.exports = sentry_close;

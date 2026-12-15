const config = require('../../../config');
const make_client_counter = require('./make_client_counter');

// Failures per client within a window: a client is blocked once it failed
// `max` times (make_client_counter).
function make_failure_counter(max, window_ms, enabled = config.rate_limiting.enabled)
{
    const counter = make_client_counter(max, window_ms, enabled);
    return {is_blocked: counter.is_blocked, retry_after_seconds: counter.retry_after_seconds, record_failure: counter.record};
}

module.exports = make_failure_counter;

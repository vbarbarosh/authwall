const HttpError = require('./HttpError');

// A request Authwall passed on has come back to it: AUTHWALL_UPSTREAM_URL
// is Authwall under another name; 508. The sentence names the setting,
// never its value, which may hold a password.
class LoopDetected extends HttpError
{
    constructor() {
        super(508, 'Loop Detected: AUTHWALL_UPSTREAM_URL points at Authwall itself');
    }
}

module.exports = LoopDetected;

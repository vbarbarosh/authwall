const HttpError = require('./HttpError');

// Too many wrong codes or passwords: the person waits before the next
// try; 429. With no sentence of its own, it says just that.
class TooManyAttempts extends HttpError
{
    constructor(message = 'Too many attempts, please try again later') {
        super(429, message);
    }
}

module.exports = TooManyAttempts;

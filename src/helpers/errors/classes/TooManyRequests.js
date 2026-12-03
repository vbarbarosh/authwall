const HttpError = require('./HttpError');

// Too many tries, or one asked again too soon: the person waits; 429.
// With no sentence of its own, it says just that.
class TooManyRequests extends HttpError
{
    constructor(message = 'Too many requests, please try again later') {
        super(429, message);
    }
}

module.exports = TooManyRequests;

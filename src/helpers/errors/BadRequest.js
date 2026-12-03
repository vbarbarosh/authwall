const HttpError = require('./HttpError');

// A request the person filled in wrong: a field missing, malformed or too
// long; 400, and the sentence they read.
class BadRequest extends HttpError
{
    constructor(message) {
        super(400, message);
    }
}

module.exports = BadRequest;

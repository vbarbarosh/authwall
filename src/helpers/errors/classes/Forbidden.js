const HttpError = require('./HttpError');

// A refusal of what the person may not do here: 403, and the sentence they read.
class Forbidden extends HttpError
{
    constructor(message) {
        super(403, message);
    }
}

module.exports = Forbidden;

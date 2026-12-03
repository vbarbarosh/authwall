const HttpError = require('./HttpError');

// What the person asks clashes with what is already so: an address
// taken, a token used, a change made meanwhile; 409, and the sentence they read.
class Conflict extends HttpError
{
    constructor(message) {
        super(409, message);
    }
}

module.exports = Conflict;

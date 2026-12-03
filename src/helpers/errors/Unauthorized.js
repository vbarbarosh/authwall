const HttpError = require('./HttpError');

// A person not known to be who they say: no sign-in, a wrong password or
// code, a link expired; 401, and the sentence they read.
class Unauthorized extends HttpError
{
    constructor(message = 'Unauthorized') {
        super(401, message);
    }
}

module.exports = Unauthorized;

const HttpError = require('./HttpError');

// Something the person asked for is not there; 404, and the sentence they
// read. Each kind has its own class: UserNotFound, PersonalAccessTokenNotFound…
class NotFound extends HttpError
{
    constructor(message) {
        super(404, message);
    }
}

module.exports = NotFound;

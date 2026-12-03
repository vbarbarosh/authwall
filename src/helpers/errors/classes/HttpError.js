const UserFriendlyError = require('@vbarbarosh/node-helpers/src/errors/UserFriendlyError');

// An answer with its HTTP status: the message is what the person sees.
class HttpError extends UserFriendlyError
{
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

module.exports = HttpError;

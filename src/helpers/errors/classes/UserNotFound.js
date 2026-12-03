const NotFound = require('./NotFound');

// The account is gone, removed while its session lived.
class UserNotFound extends NotFound
{
    constructor() {
        super('User not found');
    }
}

module.exports = UserNotFound;

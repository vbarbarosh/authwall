const NotFound = require('./NotFound');

// No token of this person has the uid asked for.
class PersonalAccessTokenNotFound extends NotFound
{
    constructor() {
        super('Personal access token not found');
    }
}

module.exports = PersonalAccessTokenNotFound;

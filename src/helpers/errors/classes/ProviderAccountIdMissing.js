const BadGateway = require('./BadGateway');

// A sign-in provider answered with no account id, or an empty one: the
// person cannot be told apart from anyone else it answered so.
class ProviderAccountIdMissing extends BadGateway
{
    constructor() {
        super('The provider did not return an account identifier');
    }
}

module.exports = ProviderAccountIdMissing;

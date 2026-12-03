const Conflict = require('./Conflict');

// The account was made with a username, or before the email flow: there is
// no address to verify or change, and the way through is adding one.
class AccountHasNoEmail extends Conflict
{
    constructor() {
        super('This account has no email address yet: add one, and a confirmation is sent to it');
    }
}

module.exports = AccountHasNoEmail;

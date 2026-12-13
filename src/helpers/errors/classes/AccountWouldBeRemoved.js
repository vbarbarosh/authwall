const Conflict = require('./Conflict');

// A proof of the mailbox would take an address from the account that holds
// it unconfirmed, and that account has nothing else to sign in with: it
// would be removed. It may be the person's own, signed up before the address
// had to be confirmed, so they say first whose it is; 409, and the choice
// they read.
class AccountWouldBeRemoved extends Conflict
{
    constructor(message = 'An account already uses this address and never confirmed it. Yours? Sign in with its password and confirm the address. Not yours? Start a new account: that one is removed.') {
        super(message);
    }
}

module.exports = AccountWouldBeRemoved;

const config = require('../../config');
const crypto = require('crypto');

// What the database keeps of a key that worked: its hash, never the key.
// A key alone, as Resend's, has no secret.
//
// A service makes its keys at random, and nobody finds one by its hash. A
// mail server's password may be one a person made up, and whoever holds a
// copy of the database could try guess after guess against a bare hash: this
// one takes a secret the database does not hold, derived from Authwall's
// root secret. With another root secret the address counts as new, and the
// start waits for the server's answer once.
function accepted_key_hash({service, key, secret = null})
{
    const text = JSON.stringify([service, key, secret]);
    if (service === 'smtp') {
        return crypto.createHmac('sha256', config.secrets.accepted_keys).update(text).digest('hex');
    }
    return crypto.createHash('sha256').update(text).digest('hex');
}

module.exports = accepted_key_hash;

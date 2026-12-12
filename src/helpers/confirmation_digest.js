const config = require('../../config');
const crypto = require('crypto');

// What stands in a waiting confirmation for a secret its request carries (a
// first password): the digest, keyed with this server's secret, so the
// session's row holds nothing a password can be tried against without it.
function confirmation_digest(secret)
{
    return crypto.createHmac('sha256', config.secrets.express_session).update(`confirmation ${secret}`).digest('base64url');
}

module.exports = confirmation_digest;

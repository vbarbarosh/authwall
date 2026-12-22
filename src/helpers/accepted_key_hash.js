const crypto = require('crypto');

// What the database keeps of a key that worked: its hash, never the key.
// A key alone, as Resend's, has no secret.
function accepted_key_hash({service, key, secret = null})
{
    return crypto.createHash('sha256').update(JSON.stringify([service, key, secret])).digest('hex');
}

module.exports = accepted_key_hash;

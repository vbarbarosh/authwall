const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');

// What the database keeps of a mark's token: a copy of the database names no
// browser's cookie.
function browser_mark_hash(token)
{
    return crypto_hash_sha256(token).toString('base64url');
}

module.exports = browser_mark_hash;

const crypto = require('crypto');

function personal_access_token_hash(token)
{
    return crypto.createHash('sha256').update(token).digest('hex');
}

module.exports = personal_access_token_hash;

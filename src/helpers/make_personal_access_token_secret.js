const random_base62 = require('./random/random_base62');

const TOKEN_SECRET_LENGTH = 43;

function make_personal_access_token_secret()
{
    return `awp_${random_base62(TOKEN_SECRET_LENGTH)}`;
}

module.exports = make_personal_access_token_secret;

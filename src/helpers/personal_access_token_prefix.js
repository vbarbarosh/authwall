const TOKEN_PREFIX_LENGTH = 16;

function personal_access_token_prefix(token)
{
    return token.slice(0, TOKEN_PREFIX_LENGTH);
}

module.exports = personal_access_token_prefix;

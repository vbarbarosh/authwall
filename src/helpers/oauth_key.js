const config = require('../../config');

// The client ID and secret of a sign-in provider, as accepted_key_hash
// takes them.
function oauth_key(oauth_provider)
{
    const service = oauth_provider.user_identity_type;
    const {client_id, client_secret} = config.flows[service.slice('oauth_'.length)];
    return {service, key: client_id, secret: client_secret};
}

module.exports = oauth_key;

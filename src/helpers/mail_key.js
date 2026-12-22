const config = require('../../config');

// The key of the mail service the settings name, as accepted_key_hash
// takes it.
function mail_key()
{
    const {provider} = config.mailer;
    const {key, secret} = config.mailer[provider];
    return {service: provider, key, secret};
}

module.exports = mail_key;

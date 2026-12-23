const config = require('../../config');

// The key of the mail service the settings name, as accepted_key_hash
// takes it. A mail server's is its whole address: a user that signs in on
// one says nothing of another.
function mail_key()
{
    const {provider} = config.mailer;
    if (provider === 'smtp') {
        return {service: provider, key: config.mailer.smtp.url};
    }
    const {key, secret} = config.mailer[provider];
    return {service: provider, key, secret};
}

module.exports = mail_key;

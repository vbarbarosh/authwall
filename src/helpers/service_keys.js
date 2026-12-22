const als = require('./als');
const mail_key = require('./mail_key');
const mail_key_check = require('./mail_key_check');
const oauth_key = require('./oauth_key');
const oauth_providers_enabled = require('./oauth_providers_enabled');
const oauth_secret_check = require('./oauth_secret_check');

// The keys of other services the settings give, each with the question
// whether its service takes it.
function service_keys()
{
    // Microsoft tells nothing of a secret without a code of its own.
    const out = oauth_providers_enabled().filter(v => v.error_secret_refused).map(function (oauth_provider) {
        return {...oauth_key(oauth_provider), check: () => oauth_secret_check(oauth_provider)};
    });
    // The fake mailer has no key to ask about.
    if (als.mailer.check_key) {
        out.push({...mail_key(), check: mail_key_check});
    }
    return out;
}

module.exports = service_keys;

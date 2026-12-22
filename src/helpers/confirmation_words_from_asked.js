const const_user_identity = require('./const/const_user_identity');

const PROVIDER_ACCOUNTS = {
    [const_user_identity.oauth_google]: 'a Google account',
    [const_user_identity.oauth_github]: 'a GitHub account',
    [const_user_identity.oauth_microsoft]: 'a Microsoft account',
    [const_user_identity.oauth_facebook]: 'a Facebook account',
    [const_user_identity.oauth_twitter]: 'an X account',
    [const_user_identity.oauth_discord]: 'a Discord account',
};

// What a mailed code confirms, in its mail's words: "Someone signed in to
// your account asked to …" (design/emails/confirm-code.txt). They are
// Authwall's own: an address or a name out of the request would be the words
// of whoever holds the session.
function confirmation_words_from_asked(asked)
{
    switch (asked?.reason) {
    case 'account_remove':
        return 'remove your account';
    case 'email_add':
        return 'add an email address';
    case 'email_change':
        return 'change your email address';
    case 'email_remove':
        return 'remove an email address';
    case 'first_password':
        return 'set a password';
    case 'pat_create':
        return 'create a personal access token';
    case 'provider_connect':
        return `connect ${PROVIDER_ACCOUNTS[asked.provider]}`;
    case 'provider_disconnect':
        return `disconnect ${PROVIDER_ACCOUNTS[asked.disconnect]}`;
    default:
        // A code asked for with no action waiting.
        return 'confirm it is you';
    }
}

module.exports = confirmation_words_from_asked;

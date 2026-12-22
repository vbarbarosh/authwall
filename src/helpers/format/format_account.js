const const_user_identity = require('../const/const_user_identity');
const format_date_pretty_24 = require('./format_date_pretty_24');
const format_stored_text = require('./format_stored_text');
const provider_emails_from_identity = require('../provider_emails_from_identity');

const PROVIDER_NAMES = new Map([
    [const_user_identity.oauth_apple, 'Apple'],
    [const_user_identity.oauth_discord, 'Discord'],
    [const_user_identity.oauth_facebook, 'Facebook'],
    [const_user_identity.oauth_github, 'GitHub'],
    [const_user_identity.oauth_google, 'Google'],
    [const_user_identity.oauth_microsoft, 'Microsoft'],
    [const_user_identity.oauth_twitter, 'X'],
]);

// Whose account it is, for an operator about to change it: its name and uid
// and when it was made, then a line for each thing that opens it. An address
// says whether it was ever confirmed: anyone can sign up with anyone's, and
// one that never was, beside a stranger's GitHub, is the stranger's account.
function format_account({user, identities})
{
    const name = user.display_name ? format_stored_text(user.display_name, {quoted: true}) : 'no name';
    const lines = identities.map(v => `  ${format_identity(v)}`);
    if (!lines.length) {
        lines.push('  no address, username or provider: nobody signs in to it');
    }
    return [`Account: ${name}, uid ${user.uid}, made on ${format_date_pretty_24(user.created_at)}`, ...lines].join('\n');
}

function format_identity(ident)
{
    switch (ident.type) {
    case const_user_identity.username:
        return `username ${format_stored_text(ident.value)}`;
    case const_user_identity.email:
        return `address ${format_stored_text(ident.value)}, ${ident.verified_at ? 'confirmed' : 'not confirmed'}`;
    default:
        return format_provider(ident);
    }
}

// A provider account by the first address its provider gave, GitHub's
// primary: its id says nothing to a person. One the provider did not confirm
// is told apart: whoever holds a Facebook account can have typed another
// person's address there.
function format_provider(ident)
{
    const name = PROVIDER_NAMES.get(ident.type) ?? ident.type;
    const [confirmed] = provider_emails_from_identity({provider_emails: ident.provider_emails});
    if (confirmed) {
        return `${name}, ${format_stored_text(confirmed)}`;
    }
    const [unconfirmed] = provider_emails_from_identity({provider_unconfirmed_emails: ident.provider_unconfirmed_emails});
    if (unconfirmed) {
        return `${name}, ${format_stored_text(unconfirmed)}, not confirmed by ${name}`;
    }
    return `${name}, no address`;
}

module.exports = format_account;

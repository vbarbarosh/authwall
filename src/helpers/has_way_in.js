const config = require('../../config');
const const_user_identity = require('./const/const_user_identity');

// Whether a fresh browser can sign in to the account with these identities.
// A stored identity is a way in only while a flow that is on accepts it
// (M-02): a provider while it is on; a username or an address with the
// account's password, while the password flow takes that name; a confirmed
// address by a magic link, or by a password reset, which ends in a password
// sign-in. An unconfirmed address gets no magic link and no reset.
function has_way_in(user, identities)
{
    const {password, magic_link} = config.flows;
    const has_username = identities.some(v => v.type === const_user_identity.username);
    const has_email = identities.some(v => v.type === const_user_identity.email);
    const has_verified_email = identities.some(v => (v.type === const_user_identity.email) && v.verified_at);
    const has_password_name = password.enabled && ((password.allow_username && has_username) || (password.allow_email && has_email));
    if (has_password_name && ((user.password_hash !== null) || (config.mailer.enabled && has_verified_email))) {
        return true;
    }
    if (magic_link.enabled && has_verified_email) {
        return true;
    }
    return identities.some(v => v.type.startsWith('oauth_') && config.flows[v.type.slice('oauth_'.length)]?.enabled);
}

module.exports = has_way_in;

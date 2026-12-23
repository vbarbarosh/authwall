const const_user_identity = require('../const/const_user_identity');
const provider_emails_from_identity = require('../provider_emails_from_identity');

// The rows of one account.
function frontend_user_identities(user_identities)
{
    return user_identities.map(function (ident) {
        return {
            uid: ident.uid,
            type: ident.type,
            value: ident.value,
            value_normalized: ident.value_normalized,
            provider_email: provider_email_from_identity(ident, user_identities),
            created_at: ident.created_at && new Date(ident.created_at).toJSON(),
            updated_at: ident.updated_at && new Date(ident.updated_at).toJSON(),
            verified_at: ident.verified_at && new Date(ident.verified_at).toJSON(),
            primary_at: ident.primary_at && new Date(ident.primary_at).toJSON(),
        };
    });
}

// The address a linked account goes by, the first one its provider gave at
// its last sign-in; null when it gave none. The identity keeps it normalized,
// "annwork@gmail.com": where the account holds the same mailbox, its own
// spelling is shown, "ann.work@gmail.com".
function provider_email_from_identity(ident, user_identities)
{
    const [email_normalized] = provider_emails_from_identity(ident);
    if (!email_normalized) {
        return null;
    }
    const same = user_identities.find(v => (v.type === const_user_identity.email) && (v.value_normalized === email_normalized));
    return same ? same.value : email_normalized;
}

module.exports = frontend_user_identities;

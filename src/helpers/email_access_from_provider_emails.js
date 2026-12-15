const EmailNotAuthorized = require('./errors/classes/EmailNotAuthorized');
const authorize_email = require('./authorize_email');

// The email access rules over the addresses a provider gives for one of its
// accounts, all of them its user's: one a deny rule names refuses the
// account, whatever the others; one no allow rule admits is left out, and
// the account comes in by those that pass, as an email sign-up comes in by
// the one mailbox it proves. Every address had to pass, and one personal
// address beside a work one kept its user out (AW-50). Returns the
// addresses admitted, in the order given, and the refusal,
// {email_normalized, error}: the denied address's, or the first left out
// when none is admitted; null otherwise, and for no address at all.
async function email_access_from_provider_emails(emails_normalized)
{
    let refusal_left_out = null;

    const emails_admitted = [];
    for (const email_normalized of emails_normalized) {
        try {
            await authorize_email(email_normalized);
            emails_admitted.push(email_normalized);
        }
        catch (error) {
            if (!(error instanceof EmailNotAuthorized)) {
                throw error;
            }
            if (!error.outside_allow_list) {
                return {emails_admitted: [], refusal: {email_normalized, error}};
            }
            refusal_left_out ??= {email_normalized, error};
        }
    }

    return {emails_admitted, refusal: emails_admitted.length ? null : refusal_left_out};
}

module.exports = email_access_from_provider_emails;

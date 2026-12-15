const Forbidden = require('./errors/classes/Forbidden');
const email_access_from_provider_emails = require('./email_access_from_provider_emails');
const has_email_access_rules = require('./has_email_access_rules');
const normalize_email = require('./normalize/normalize_email');

// The addresses a provider gave that the email access rules admit, each
// beside its normalized form: the sign-in knows no other. One a deny rule
// names refuses it; one outside the allow lists is left out, so it is not
// stored, mailed or shown, and finds no account
// (email_access_from_provider_emails).
async function authorize_oauth_emails(emails, {require_one_when_access_rules = false} = {})
{
    const emails_given = emails.map(v => ({email: v, email_normalized: normalize_email(v)})).filter(v => v.email_normalized);

    if (require_one_when_access_rules && has_email_access_rules() && !emails_given.length) {
        throw new Forbidden('A verified email is required');
    }

    const {emails_admitted, refusal} = await email_access_from_provider_emails(emails_given.map(v => v.email_normalized));
    if (refusal) {
        throw refusal.error;
    }

    return emails_given.filter(v => emails_admitted.includes(v.email_normalized));
}

module.exports = authorize_oauth_emails;

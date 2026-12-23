const EmailNotAuthorized = require('./errors/classes/EmailNotAuthorized');
const config = require('../../config');
const is_domain_denied_by = require('./is_domain_denied_by');
const is_email_denied_by = require('./is_email_denied_by');

async function authorize_email(email_normalized)
{
    // The rules name an address in its composed spelling; an account may hold
    // it in a Unicode spelling of its own (name_normalized_find).
    const email = email_normalized.normalize('NFC');
    const [_, domain] = email.split('@');
    const has_allowed_emails = config.access.allowed_emails.length > 0;
    const has_allowed_domains = config.access.allowed_domains.length > 0;

    // A denied address names a mailbox, and denies the addresses that reach
    // it: its +tag variants and its other spellings, bad+1@corp.test,
    // bad@corp.test. and bad@googlemail.com for bad@gmail.com.
    if (config.access.denied_emails.some(v => is_email_denied_by(email, v))) {
        throw new EmailNotAuthorized('Email is not allowed');
    }

    if (config.access.allowed_emails.includes(email)) {
        return;
    }

    // denylist (always enforced): the domain and the domains under it
    if (config.access.denied_domains.some(v => is_domain_denied_by(domain, v))) {
        throw new EmailNotAuthorized('Email domain is not allowed');
    }

    if (has_allowed_domains && config.access.allowed_domains.includes(domain)) {
        return;
    }

    // allowlist default deny, past every deny rule: unlisted, not denied
    if (has_allowed_domains) {
        throw new EmailNotAuthorized('Email domain is not allowed', {outside_allow_list: true});
    }

    if (has_allowed_emails) {
        throw new EmailNotAuthorized('Email is not allowed', {outside_allow_list: true});
    }
}

module.exports = authorize_email;

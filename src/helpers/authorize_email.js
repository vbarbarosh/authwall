const EmailNotAuthorized = require('./errors/EmailNotAuthorized');
const config = require('../../config');

async function authorize_email(email_normalized)
{
    const [_, domain] = email_normalized.split('@');
    const has_allowed_emails = config.access.allowed_emails.length > 0;
    const has_allowed_domains = config.access.allowed_domains.length > 0;

    // A denied address names a person, and most mail hosts deliver its "+tag"
    // variants to the same mailbox: bad+1@corp.test is bad@corp.test. Gmail's
    // tags are folded by normalize_email already.
    const denied = config.access.denied_emails;
    if (denied.includes(email_normalized) || denied.includes(email_without_tag(email_normalized))) {
        throw new EmailNotAuthorized('Email is not allowed');
    }

    if (config.access.allowed_emails.includes(email_normalized)) {
        return;
    }

    // denylist (always enforced)
    if (config.access.denied_domains.includes(domain)) {
        throw new EmailNotAuthorized('Email domain is not allowed');
    }

    if (has_allowed_domains && config.access.allowed_domains.includes(domain)) {
        return;
    }

    // allowlist default deny
    if (has_allowed_domains) {
        throw new EmailNotAuthorized('Email domain is not allowed');
    }

    if (has_allowed_emails) {
        throw new EmailNotAuthorized('Email is not allowed');
    }
}

// bad+anything@corp.test → bad@corp.test: the local part up to its first "+".
function email_without_tag(email_normalized)
{
    const at = email_normalized.lastIndexOf('@');
    return email_normalized.slice(0, at).split('+')[0] + email_normalized.slice(at);
}

module.exports = authorize_email;

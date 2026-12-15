const email_without_tag = require('./email_without_tag');
const mail_domain_from_domain = require('./mail_domain_from_domain');

// Whether an address reaches the mailbox a denied address names: as written,
// or without its +tag, which most mail hosts deliver to the same mailbox
// (bad+1@corp.test is bad@corp.test). Both sides are compared as the mailbox
// they reach, so another spelling of the same one is denied with it.
function is_email_denied_by(email_normalized, denied_email)
{
    const mailbox_denied = mailbox_from_email(denied_email);
    return (mailbox_from_email(email_normalized) === mailbox_denied)
        || (mailbox_from_email(email_without_tag(email_normalized)) === mailbox_denied);
}

// bad@googlemail.com and b.a.d+1@gmail.com. → bad@gmail.com: the domain in
// its one spelling, and at Gmail, which ignores them, the name without its
// dots and +tag, as normalize_email writes a Gmail address.
function mailbox_from_email(email)
{
    const at = email.lastIndexOf('@');
    const local = email.slice(0, at);
    const domain = mail_domain_from_domain(email.slice(at + 1));
    if (domain === 'gmail.com') {
        return `${local.split('+')[0].replace(/\./g, '')}@gmail.com`;
    }
    return `${local}@${domain}`;
}

module.exports = is_email_denied_by;

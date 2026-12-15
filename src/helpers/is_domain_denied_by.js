const mail_domain_from_domain = require('./mail_domain_from_domain');

// Whether a domain is the denied one or a domain under it, in any spelling
// of either: the owner of evil.test runs mail.evil.test too, so denying one
// and not the other keeps nobody out. notevil.test is another domain.
function is_domain_denied_by(domain, denied_domain)
{
    const mail_domain = mail_domain_from_domain(domain);
    const mail_domain_denied = mail_domain_from_domain(denied_domain);
    return (mail_domain === mail_domain_denied) || mail_domain.endsWith(`.${mail_domain_denied}`);
}

module.exports = is_domain_denied_by;

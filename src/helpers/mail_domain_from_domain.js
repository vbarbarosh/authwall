const url = require('url');

// The one spelling of a domain the deny lists compare: mail reaches the same
// domain in Unicode and in punycode, with an ideographic dot and with a
// final dot, and googlemail.com is Gmail's other name for gmail.com. Only
// the deny check reads domains so: an allow list admits a domain as written.
function mail_domain_from_domain(domain)
{
    const ascii = url.domainToASCII(domain) || domain;
    return ascii.replace(/\.+$/, '').replace(/(^|\.)googlemail\.com$/, '$1gmail.com');
}

module.exports = mail_domain_from_domain;

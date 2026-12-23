const is_unset = require('./is_unset');
const parse_smtp_url = require('../parse/parse_smtp_url');

// A `before` validator for the address of a mail server: unset leaves SMTP
// off; an address parse_smtp_url reads is kept, trimmed; any other stops the
// start with its error. See strict_enum.
function strict_smtp_url(value)
{
    if (is_unset(value)) {
        return undefined;
    }
    const trimmed = String(value).trim();
    parse_smtp_url(trimmed);
    return trimmed;
}

module.exports = strict_smtp_url;

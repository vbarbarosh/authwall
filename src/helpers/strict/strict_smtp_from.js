const is_unset = require('./is_unset');
const parse_smtp_from = require('../parse/parse_smtp_from');

// A `before` validator for who the letters come from: unset leaves SMTP
// off; a value parse_smtp_from reads is kept, trimmed; any other stops the
// start with its error. See strict_enum.
function strict_smtp_from(value)
{
    if (is_unset(value)) {
        return undefined;
    }
    const trimmed = String(value).trim();
    parse_smtp_from(trimmed);
    return trimmed;
}

module.exports = strict_smtp_from;

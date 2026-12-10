const is_unset = require('./is_unset');

// A `before` validator for a text setting with a default: unset falls
// through to the field default, as a blank line of an env file means; any
// other text is the value as written. See strict_int.
function strict_str(value)
{
    if (is_unset(value)) {
        return undefined;
    }
    return value;
}

module.exports = strict_str;

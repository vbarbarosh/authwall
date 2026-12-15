const is_unset = require('./is_unset');

// A `before` validator for a retention period of config/settings.yaml:
// unset falls through to the field's default; a whole number of days,
// 0 to keep the records forever, is kept; anything else is a startup
// error. The `int` type made 0.5 a 0, kept forever, and `abc` the
// default, with no word. See strict_int.
function strict_retention_days(setting_name)
{
    return function (value) {
        if (is_unset(value)) {
            return undefined;
        }
        const text = String(value).trim();
        const days = Number(text);
        if (!text || !Number.isInteger(days) || (days < 0)) {
            throw new Error(`${setting_name} must be a whole number of days, 0 to keep them forever, got ${JSON.stringify(value)}`);
        }
        return days;
    };
}

module.exports = strict_retention_days;

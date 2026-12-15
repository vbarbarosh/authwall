const is_unset = require('./is_unset');

// The words strict_bool takes for on
const ON = new Set(['1', 'yes', 'true', 'on', 'y']);

// A `before` validator for AUTHWALL_RATE_LIMITING: `0` turns rate limiting
// off; unset, or a word for on, leaves it on. It took `0` alone for off and
// anything else for on, so `off`, `false` and `no` kept it on, the
// opposite of what they say. Taking them for off would turn the limits off
// with no word where they run today: they stop the start instead, as any
// other value does, saying what to write. See strict_enum.
function strict_rate_limiting(env_name)
{
    return function (value) {
        if (is_unset(value)) {
            return undefined;
        }
        if (String(value) === '0') {
            return 0;
        }
        if (ON.has(String(value).trim().toLowerCase())) {
            return 1;
        }
        throw new Error(`${env_name}: write 0 to turn rate limiting off, or leave it unset; got ${JSON.stringify(value)}`);
    };
}

module.exports = strict_rate_limiting;

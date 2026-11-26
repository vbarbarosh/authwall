const is_unset = require('./is_unset');

// A `before` validator for a URL setting: unset falls through to the field
// default; anything but an http:// or https:// URL is a startup error that
// names the variable and shows `example`. The value is never printed: an
// upstream URL may carry a password (render_config_summary redacts it).
// See strict_enum.
function strict_http_url(env_name, example)
{
    return function (value) {
        if (is_unset(value)) {
            return undefined;
        }
        const trimmed = String(value).trim();
        if (!['http:', 'https:'].includes(URL.parse(trimmed)?.protocol)) {
            throw new Error(`${env_name} must be an http:// or https:// URL, such as ${example}`);
        }
        return trimmed;
    };
}

module.exports = strict_http_url;

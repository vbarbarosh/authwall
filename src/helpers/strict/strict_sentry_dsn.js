const is_unset = require('./is_unset');

// A Sentry DSN as the Sentry SDK takes it (@sentry/core, dsnFromString and
// validateDsn): scheme://key[:pass]@host[:port]/[path/]project, the scheme
// http or https, the project starting with its number.
const SENTRY_DSN = /^(?:(\w+):)\/\/(?:(\w+)(?::(\w+)?)?@)((?:\[[:.%\w]+\]|[\w.-]+))(?::(\d+))?\/(.+)/;

// A `before` validator for the Sentry DSN: unset leaves Sentry off; a DSN
// is kept, trimmed; anything else is a startup error. The SDK turned any
// other value down with a line on stderr and sent nothing, while the
// start's summary said "Sentry: enabled". The message holds no part of the
// value, for a DSN carries the project's key. See strict_enum.
function strict_sentry_dsn(env_name)
{
    return function (value) {
        if (is_unset(value)) {
            return undefined;
        }
        const dsn = String(value).trim();
        if (!is_sentry_dsn(dsn)) {
            throw new Error(`${env_name} must be a Sentry DSN, as https://<key>@o1.ingest.sentry.io/<project number>, copied whole from the project's Client Keys (DSN) in Sentry, or unset to send Sentry nothing: the value set is not one, and Sentry would get nothing from it`);
        }
        return dsn;
    };
}

function is_sentry_dsn(dsn)
{
    const match = dsn.match(SENTRY_DSN);
    if (!match) {
        return false;
    }
    const protocol = match[1];
    const project = match[6].split('/').pop();
    return ['http', 'https'].includes(protocol) && /^\d/.test(project);
}

module.exports = strict_sentry_dsn;

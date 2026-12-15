const DEFAULT_MODE = 'link_and_code';
const DISABLED_VALUES = new Set(['off', 'disabled']);
const MODES = new Set(['link', 'code', 'link_and_code']);

function parse_magic_link_setting(value, {mailer_enabled, env_name = 'AUTHWALL_MAGIC_LINK'} = {})
{
    const normalized = String(value ?? 'auto').trim().toLowerCase();

    if (normalized === 'auto') {
        return {
            enabled: !!mailer_enabled,
            mode: DEFAULT_MODE,
        };
    }

    if (DISABLED_VALUES.has(normalized)) {
        return {
            enabled: false,
            mode: DEFAULT_MODE,
        };
    }

    if (MODES.has(normalized)) {
        if (!mailer_enabled) {
            throw new Error(`${env_name}=${normalized} requires a configured mailer`);
        }
        return {
            enabled: true,
            mode: normalized,
        };
    }

    // A value outside the list stops the start (AW-38): read as off, with a
    // warning, a mistyped `link` started with nothing confirmed.
    throw new Error(`${env_name} must be one of auto, off, disabled, link, code, link_and_code; got ${JSON.stringify(value)}`);
}

module.exports = parse_magic_link_setting;

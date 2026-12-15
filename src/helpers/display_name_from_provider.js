const normalize_text = require('./normalize/normalize_text');

// The most a profile takes (routes/profile.js).
const DISPLAY_NAME_LENGTH = 100;

// A provider's name for its user as an account keeps it, as a profile keeps
// a typed one: no control characters, at most 100 characters, each kept
// whole. Whoever holds the provider account writes it: its line breaks
// reached the greeting of Authwall's mails, and a name over the column
// failed the sign-up on MySQL and PostgreSQL. Null for none.
function display_name_from_provider(name)
{
    if (typeof name !== 'string') {
        return null;
    }
    const display_name = Array.from(normalize_text(name).trim()).slice(0, DISPLAY_NAME_LENGTH).join('').trim();
    return display_name || null;
}

module.exports = display_name_from_provider;

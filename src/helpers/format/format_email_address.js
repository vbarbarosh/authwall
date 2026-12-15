const normalize_text = require('../normalize/normalize_text');

function format_email_address(input)
{
    if (!input) {
        throw new Error('Missing email input');
    }

    if (Array.isArray(input)) {
        return input.map(format_email_address).join(', ');
    }

    if (typeof input === 'string') {
        return input;
    }

    if (typeof input === 'object') {
        if (!input.email) {
            throw new Error('Missing email');
        }

        const name = input.name ? format_email_name(input.name) : '';
        if (!name) {
            return input.email;
        }

        return `${name} <${input.email}>`;
    }

    throw new Error('Invalid email input');
}

// A name as RFC 5322 reads it whole: as it is with none of the characters
// that mean something in an address, quoted otherwise, a backslash and a
// quote escaped inside the quotes. No control character, which no quoted
// name may hold, and none at all when only spaces are left. A backslash
// left as it was closed the quotes early, and the rest of the name read
// as a mailbox of its own (AW-09).
function format_email_name(name)
{
    const text = normalize_text(String(name)).trim();
    if (!/[()<>[\]:;@\\,."]/.test(text)) {
        return text;
    }
    return `"${text.replace(/[\\"]/g, '\\$&')}"`;
}

module.exports = format_email_address;

// The entries of an access rule, each in the composed spelling of its accents,
// as normalize_email writes the address it is compared with.
function parse_domains(value)
{
    if (!value) {
        return [];
    }

    // A list from config/settings.yaml, trimmed as the variable's entries
    // are. An empty entry is kept, for the start to refuse: dropped, an
    // allow list of one empty entry would let in everyone, not no one.
    if (Array.isArray(value)) {
        return value.map(v => v.trim().toLowerCase().normalize('NFC'));
    }

    // string from env
    return value.split(',').map(v => v.trim().toLowerCase().normalize('NFC')).filter(Boolean);
}

module.exports = parse_domains;

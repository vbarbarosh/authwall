function parse_domains(value)
{
    if (!value) {
        return [];
    }

    // A list from config/settings.yaml, trimmed as the variable's entries
    // are. An empty entry is kept, for the start to refuse: dropped, an
    // allow list of one empty entry would let in everyone, not no one.
    if (Array.isArray(value)) {
        return value.map(v => v.trim().toLowerCase());
    }

    // string from env
    return value.split(',').map(v => v.trim().toLowerCase()).filter(Boolean);
}

module.exports = parse_domains;

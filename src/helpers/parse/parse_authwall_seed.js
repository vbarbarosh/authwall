const const_bcrypt = require('../const/const_bcrypt');

function parse_authwall_seed(value)
{
    const out = seed_entries_from_value(value);
    // A password counts whole, as one set on the page does: bcrypt would
    // drop what comes after its 72 bytes (AW-114). Refused by its place, and
    // never quoted. A list is one written in config/settings.yaml: the
    // variable's value reaches here as a string (resolve_yaml_vars).
    for (const [i, entry] of out.entries()) {
        if ((typeof entry?.password === 'string') && (Buffer.byteLength(entry.password) > const_bcrypt.max_password_bytes)) {
            if (Array.isArray(value)) {
                throw new Error(`config/settings.yaml seed_users: user ${i + 1} has a password of more than ${const_bcrypt.max_password_bytes} bytes, of which bcrypt reads ${const_bcrypt.max_password_bytes}: what comes after would not count; use a shorter one`);
            }
            throw new Error(`AUTHWALL_SEED: entry ${i + 1} has a password of more than ${const_bcrypt.max_password_bytes} bytes, of which bcrypt reads ${const_bcrypt.max_password_bytes}: what comes after would not count; use a shorter one`);
        }
    }
    return out;
}

function seed_entries_from_value(value)
{
    if (!value) {
        return [];
    }

    // YAML-parsed array (inline config in settings.yaml)
    if (Array.isArray(value)) {
        return value;
    }

    const str = String(value).trim();
    if (!str) {
        return [];
    }

    // JSON format: [{"username":"foo","password":"pass123","emails":["email@domain.com"]}]
    if (str.startsWith('[')) {
        return parse_seed_json(str).map(function (v) {
            return {
                username: v.username,
                password: v.password,
                display_name: v.display_name,
                email: Array.isArray(v.emails) ? v.emails : (v.emails ? [v.emails] : []),
            };
        });
    }

    // Compact format: username:password:email1,email2;username2:password2:email3
    return str.split(';').filter(Boolean).map(parse_seed_compact);
}

// One entry of the compact form, username:password or
// username:password:emails. A ":" or a ";" inside a field moves the
// fields: the password was cut at it, and its rest read as the addresses or
// as a user of its own (AW-128). Such an entry is refused by its place and
// never quoted: the seed holds passwords.
function parse_seed_compact(entry, i)
{
    const parts = entry.split(':');
    if (parts.length > 3) {
        throw new Error(`AUTHWALL_SEED: entry ${i + 1} has more than three fields; a password with ":" or ";" in it goes in the JSON form`);
    }
    if (parts.length < 2) {
        throw new Error(`AUTHWALL_SEED: entry ${i + 1} has no ":"; an entry is username:password:emails, and "," separates its addresses`);
    }
    return {
        username: parts[0],
        password: parts[1],
        email: (parts[2] ?? '').split(',').filter(Boolean),
    };
}

// The seed's JSON, or an error that names the place and never the text: an
// uncaught JSON.parse error prints its input, every password of the seed,
// at every restart (AW-127). AUTHWALL_SEED_FILE's parser does the same.
function parse_seed_json(str)
{
    let out = null;
    try {
        out = JSON.parse(str);
    }
    catch {
        throw new Error('AUTHWALL_SEED: not valid JSON');
    }
    if (!Array.isArray(out) || out.some(v => (typeof v !== 'object') || (v === null) || Array.isArray(v))) {
        throw new Error('AUTHWALL_SEED: a JSON seed is an array of objects');
    }
    return out;
}

module.exports = parse_authwall_seed;

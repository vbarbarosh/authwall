const const_user_identity = require('./const/const_user_identity');
const normalize_email = require('./normalize/normalize_email');
const normalize_username = require('./normalize/normalize_username');

// The identities a seed names, each once: an address given twice, in
// another letter case, is one identity.
function identities_from_seed({username, email})
{
    const out = [];
    const keys = new Set();
    const emails = Array.isArray(email) ? email : [email].filter(Boolean);
    const candidates = [
        {type: const_user_identity.username, value: username, value_normalized: normalize_username(username)},
        ...emails.map(v => ({type: const_user_identity.email, value: v, value_normalized: normalize_email(v)})),
    ];
    for (const candidate of candidates) {
        const key = `${candidate.type}:${candidate.value_normalized}`;
        if (candidate.value_normalized && !keys.has(key)) {
            keys.add(key);
            out.push(candidate);
        }
    }
    return out;
}

module.exports = identities_from_seed;

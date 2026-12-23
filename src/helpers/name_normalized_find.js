const const_user_identity = require('./const/const_user_identity');
const db = require('../../db');
const normalize_email = require('./normalize/normalize_email');
const normalize_username = require('./normalize/normalize_username');

// The stored name, a value_normalized of user_identities, that the address
// or the username a person typed to get in stands for; null when it is none.
// Up to 1.17 each Unicode spelling of a name was a name of its own: "José"
// with its é in one character, and with an e and its accent. The migration
// that made them one name left an account its own spelling where another
// account holds the composed one, and that account is found by the spelling
// it was made with. For the ways in alone: a name stored anew is always the
// composed one, normalize_email's or normalize_username's.
async function name_normalized_find(type, name)
{
    const is_email = (type === const_user_identity.email);
    const value_normalized = is_email ? normalize_email(name) : normalize_username(name);
    const value_typed = is_email ? name.trim().toLowerCase() : name.trim();
    if ((value_normalized === null) || (value_typed === value_typed.normalize('NFC'))) {
        return value_normalized;
    }
    const ident = await db('user_identities').where({type, value_normalized: value_typed}).first('id');
    return ident ? value_typed : value_normalized;
}

module.exports = name_normalized_find;

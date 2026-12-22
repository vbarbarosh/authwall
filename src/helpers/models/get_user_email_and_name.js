const const_user_identity = require('../const/const_user_identity');
const db = require('../../../db');

// Resolves the address a message to this user should go to: the primary
// one, else a verified one, else what there is. An email change makes the
// primary a new row, so the oldest verified address may be another one. With
// verified_only, an account whose only address is unverified gets null —
// security notifications must not reach an address nobody has proven control
// of, since anyone can register any address.
// The account's name comes with a verified address only: at another one it
// is a stranger's words from Authwall's address, a greeting written to read
// as a message of its own.
async function get_user_email_and_name(user_id, {verified_only = false} = {})
{
    const ident = await db('user_identities')
        .where({type: const_user_identity.email, user_id})
        .orderByRaw('primary_at IS NULL ASC')
        .orderByRaw('verified_at IS NULL ASC')
        .orderBy('id')
        .first();
    if (!ident || (verified_only && !ident.verified_at)) {
        return null;
    }

    if (!ident.verified_at) {
        return {name: null, email: ident.value};
    }
    const user = await db('users').where({id: user_id}).first();
    return {name: user.display_name, email: ident.value};
}

module.exports = get_user_email_and_name;

const db = require('../../db');

// Gives back a try password_try_reserve took: the password was right, or it
// was never compared.
async function password_try_release(uid)
{
    await db('password_tries').where({uid}).delete();
}

module.exports = password_try_release;

const db = require('../../db');

// Marks a try password_try_reserve took as failed: the password was wrong, or
// the access rules refused the account. It counts on to the end of its hour,
// and the tries waiting for the ones in flight learn at once that it was not
// given back.
async function password_try_fail(uid)
{
    await db('password_tries').where({uid}).update({failed_at: new Date()});
}

module.exports = password_try_fail;

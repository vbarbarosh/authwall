const db = require('../../../db');

// The account and every row that is its own, in the caller's transaction.
// Its auth events stay, pointing at no account: they are the record of it.
async function users_remove(user_id)
{
    await db('confirm_codes').where({user_id}).del();
    await db('email_change_tokens').where({user_id}).del();
    await db('email_verify_tokens').where({user_id}).del();
    await db('password_reset_tokens').where({user_id}).del();
    await db('personal_access_tokens').where({user_id}).del();
    await db('sessions').where({user_id}).del();
    await db('browser_marks').where({user_id}).del();
    await db('user_identities').where({user_id}).del();
    await db('auth_events').where({user_id}).update({user_id: null});
    await db('users').where({id: user_id}).del();
}

module.exports = users_remove;

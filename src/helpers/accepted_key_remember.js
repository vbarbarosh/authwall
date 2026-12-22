const accepted_key_hash = require('./accepted_key_hash');
const db = require('../../db');

// Two copies of Authwall started at once may both remember one key.
async function accepted_key_remember(service_key)
{
    await db('accepted_keys').insert({key_hash: accepted_key_hash(service_key), created_at: new Date()}).onConflict('key_hash').ignore();
}

module.exports = accepted_key_remember;

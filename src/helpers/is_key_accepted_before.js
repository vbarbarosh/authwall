const accepted_key_hash = require('./accepted_key_hash');
const db = require('../../db');

// Whether the service took this key at an earlier start or on another day.
async function is_key_accepted_before(service_key)
{
    const row = await db('accepted_keys').where({key_hash: accepted_key_hash(service_key)}).first('id');
    return Boolean(row);
}

module.exports = is_key_accepted_before;

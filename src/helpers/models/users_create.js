const assert_sign_up_enabled = require('../assert/assert_sign_up_enabled');
const db = require('../../../db');
const random_slug = require('../random/random_slug');
const random_uid_user = require('../random/random_uid_user');

// Runs inside transactions, so it takes a password's hash, never the
// password: a hash made in one held its connection, on SQLite the only one,
// and every other page waited for it.
async function users_create(params = {}, {seed = false} = {})
{
    // Startup seeds are operator provisioning, independent of public signup.
    if (!seed) {
        assert_sign_up_enabled();
    }

    const uid = params.uid ?? random_uid_user();
    const slug = params.slug ?? random_slug();
    const password_hash = params.password_hash ?? null;
    const display_name = params.display_name ?? null;
    const avatar_url = params.avatar_url ?? null;

    const now = new Date();
    await db('users').insert({
        uid,
        slug,
        password_hash,
        display_name,
        avatar_url,
        created_at: now,
        updated_at: now,
    });

    return db('users').where('uid', uid).first();
}

module.exports = users_create;

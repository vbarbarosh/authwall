// When the account was first let past sign-in with nothing left to confirm:
// from then on it is in use, and no sign-up with its address removes it,
// whatever is required later (src/helpers/pending_email_find_to_release.js).
// An account that never got past the confirmation has none.

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
    await knex.schema.alterTable('users', function (table) {
        table.datetime('entered_at').nullable().after('avatar_url');
    });
    // The accounts in use at the upgrade: a session held at the confirmation
    // carries the address it waits for, with no time of its confirmation;
    // any other session of an account reached the app.
    const let_in = knex('sessions')
        .select('user_id')
        .whereNotNull('user_id')
        .whereNot('custom', 'like', '%"email_verified_at":null%');
    await knex('users').whereIn('id', let_in).update({entered_at: new Date()});
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
    // In place, on each database: knex drops a column of SQLite by making
    // the table again, which every session and identity of a user refuses.
    await knex.raw(`
        ALTER TABLE
            users
        DROP COLUMN
            entered_at
    `);
};

/**
 * Whether a run of up stopped in the middle left a part of it, on MySQL:
 * its first column (db/migrations/README.md).
 * @param { import("knex").Knex } knex
 * @returns { Promise<boolean> }
 */
exports.is_made_in_part = async function (knex) {
    return await knex.schema.hasColumn('users', 'entered_at');
};

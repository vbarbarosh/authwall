const utf8mb4_bin = require('../utf8mb4_bin');

// A change of the primary address needs the current primary's approval before
// the new address is asked to confirm (primary_change_needs_both_addresses.md).
// Requests pending at migration time stay unapproved and expire.

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
    await knex.schema.alterTable('email_change_tokens', function (table) {
        utf8mb4_bin(table.string('approve_token_hash', 64).nullable().after('token_hash').comment('SHA256 of the link mailed to the current primary'));
        table.datetime('approved_at').nullable().after('approve_token_hash');
        table.unique(['approve_token_hash']);
    });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
    // MySQL drops two columns in a statement each: a run of this down
    // stopped between them left approve_token_hash alone.
    const is_approved_at_left = await knex.schema.hasColumn('email_change_tokens', 'approved_at');
    await knex.schema.alterTable('email_change_tokens', function (table) {
        // MySQL drops the unique key with its column; a run stopped
        // between the two statements of up, on MySQL, left the columns
        // without it.
        if (knex.client.config.custom.name !== 'mysql') {
            table.dropUnique(['approve_token_hash']);
        }
        if (is_approved_at_left) {
            table.dropColumn('approved_at');
        }
        table.dropColumn('approve_token_hash');
    });
};

/**
 * Whether a run of up stopped in the middle left a part of it, on MySQL:
 * its first column (db/migrations/README.md).
 * @param { import("knex").Knex } knex
 * @returns { Promise<boolean> }
 */
exports.is_made_in_part = async function (knex) {
    return await knex.schema.hasColumn('email_change_tokens', 'approve_token_hash');
};

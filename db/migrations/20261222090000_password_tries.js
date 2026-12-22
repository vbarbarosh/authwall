const is_table_empty = require('../is_table_empty');
const utf8mb4_bin = require('../utf8mb4_bin');

// The passwords tried at sign-in within the last hour, each by the name it
// was typed for, normalized (src/helpers/password_try_reserve.js): in flight
// while failed_at is empty, failed once it is set. A row goes at once when
// its password was right or it was never compared, with the account's new
// password, and with the hourly pass of records_prune once it is an hour
// old.

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
    await knex.schema.createTable('password_tries', function (table) {
        table.increments('id');
        utf8mb4_bin(table.string('uid', 32).notNullable());
        utf8mb4_bin(table.string('identity_type', 32).notNullable().comment('email | username'));
        utf8mb4_bin(table.string('identity_value_normalized', 255).notNullable());

        // dates
        table.datetime('created_at').notNullable();
        table.datetime('failed_at').nullable();

        // unique
        table.unique(['uid']);

        // indexes
        table.index(['created_at']);

        // composite indexes
        table.index(['identity_type', 'identity_value_normalized', 'created_at'], 'password_tries_name_created_at_index');
    });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
    await knex.schema.dropTable('password_tries');
};

/**
 * Whether a run of up stopped in the middle left a part of it, on MySQL:
 * the table, holding no row (db/migrations/README.md).
 * @param { import("knex").Knex } knex
 * @returns { Promise<boolean> }
 */
exports.is_made_in_part = async function (knex) {
    return await is_table_empty(knex, 'password_tries');
};

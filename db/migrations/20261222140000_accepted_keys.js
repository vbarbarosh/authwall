const is_table_empty = require('../is_table_empty');
const utf8mb4_bin = require('../utf8mb4_bin');

// The keys of other services that worked, each once
// (src/helpers/accepted_key_remember.js). A key its service refuses stops
// the start unless it is here: it was deleted since, and a restart must
// not close the app for that.

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
    await knex.schema.createTable('accepted_keys', function (table) {
        table.increments('id');
        utf8mb4_bin(table.string('key_hash', 64).notNullable().comment('sha256 of the service, the key and its secret'));

        // dates
        table.datetime('created_at').notNullable();

        // unique
        table.unique(['key_hash']);
    });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
    await knex.schema.dropTable('accepted_keys');
};

/**
 * Whether a run of up stopped in the middle left a part of it, on MySQL:
 * the table, holding no row (db/migrations/README.md).
 * @param { import("knex").Knex } knex
 * @returns { Promise<boolean> }
 */
exports.is_made_in_part = async function (knex) {
    return await is_table_empty(knex, 'accepted_keys');
};

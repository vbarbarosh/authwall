const is_table_empty = require('../is_table_empty');
const utf8mb4_bin = require('../utf8mb4_bin');

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
    await knex.schema.createTable('sessions', function (table) {
        table.increments('id');
        utf8mb4_bin(table.string('uid', 32).notNullable());
        table.integer('user_id').unsigned().nullable();
        utf8mb4_bin(table.string('user_uid', 32).nullable());
        table.string('ip', 64).notNullable();
        table.string('ua', 512).notNullable().comment('User Agent');

        // custom
        table.text('custom').notNullable();

        // dates
        table.datetime('created_at').notNullable();
        table.datetime('updated_at').notNullable();
        table.datetime('expires_at').notNullable();
        table.datetime('last_seen_at').notNullable();

        // constraints
        table.unique(['uid']);

        // foreign keys
        table.foreign('user_id').references('id').inTable('users').onDelete('RESTRICT');

        // indexes
        table.index(['user_id']);
        table.index(['expires_at']);
    });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
    await knex.schema.dropTable('sessions');
};

/**
 * Whether a run of up stopped in the middle left a part of it, on MySQL:
 * the table, holding no row (db/migrations/README.md).
 * @param { import("knex").Knex } knex
 * @returns { Promise<boolean> }
 */
exports.is_made_in_part = async function (knex) {
    return await is_table_empty(knex, 'sessions');
};

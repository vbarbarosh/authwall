const is_table_empty = require('../is_table_empty');

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
    await knex.schema.createTable('password_reset_tokens', function (table) {
        table.increments('id');
        table.integer('user_id').unsigned().notNullable();
        table.string('token_hash', 64).notNullable().comment('Store only SHA256(token). If DB leaks, reset links cannot be used.');

        // dates
        table.datetime('created_at').notNullable();
        table.datetime('updated_at').notNullable();
        table.datetime('expires_at').notNullable();
        table.datetime('used_at');

        // constraints
        table.unique(['token_hash']);

        // foreign keys
        table.foreign('user_id').references('id').inTable('users').onDelete('RESTRICT');

        // indexes
        table.index(['user_id']);
    });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
    await knex.schema.dropTable('password_reset_tokens');
};

/**
 * Whether a run of up stopped in the middle left a part of it, on MySQL:
 * the table, holding no row (db/migrations/README.md).
 * @param { import("knex").Knex } knex
 * @returns { Promise<boolean> }
 */
exports.is_made_in_part = async function (knex) {
    return await is_table_empty(knex, 'password_reset_tokens');
};

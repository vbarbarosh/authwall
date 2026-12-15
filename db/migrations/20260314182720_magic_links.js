const is_table_empty = require('../is_table_empty');

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
    await knex.schema.createTable('magic_links', function (table) {
        table.increments('id');
        table.string('email', 255).notNullable();
        table.string('email_normalized', 255).notNullable();
        table.string('code_hash', 255);
        table.string('token_hash', 64).notNullable();
        table.integer('attempts').notNullable().defaultTo(0);

        // dates
        table.datetime('created_at').notNullable();
        table.datetime('updated_at').notNullable();
        table.datetime('expires_at').notNullable();
        table.datetime('used_at').nullable();

        // constraints
        table.unique(['token_hash']);

        // indexes
        table.index(['email_normalized']);

        // composite indexes
        // To prevent spamming email requests: last email sent in 5 minutes
        table.index(['email_normalized', 'created_at']);
    });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
    await knex.schema.dropTable('magic_links');
};

/**
 * Whether a run of up stopped in the middle left a part of it, on MySQL:
 * the table, holding no row (db/migrations/README.md).
 * @param { import("knex").Knex } knex
 * @returns { Promise<boolean> }
 */
exports.is_made_in_part = async function (knex) {
    return await is_table_empty(knex, 'magic_links');
};

const is_table_empty = require('../is_table_empty');
const utf8mb4_bin = require('../utf8mb4_bin');

// The browsers that signed in to an account: each keeps the token of its
// mark in a cookie, the row keeps its hash (src/helpers/browser_mark_give.js).
// A marked browser is not held by the limit others spend on the account's
// names (password_try_reserve.js, is_sign_in_code_budget_spent.js). A row goes
// with the account, when another browser sets a new password, and when no
// sign-in renewed it for 400 days.

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
    await knex.schema.createTable('browser_marks', function (table) {
        table.increments('id');
        utf8mb4_bin(table.string('uid', 32).notNullable());
        table.integer('user_id').unsigned().notNullable();
        utf8mb4_bin(table.string('token_hash', 64).notNullable().comment('sha256 of the token in the browser\'s cookie, base64url'));

        // dates
        table.datetime('created_at').notNullable();
        table.datetime('used_at').notNullable().comment('The last sign-in that renewed it');

        // foreign keys
        table.foreign('user_id').references('id').inTable('users').onDelete('RESTRICT');

        // unique
        table.unique(['uid']);
        table.unique(['token_hash']);

        // indexes
        table.index(['used_at']);

        // composite indexes
        // The marks of an account, the most recently used first
        table.index(['user_id', 'used_at']);
    });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
    await knex.schema.dropTable('browser_marks');
};

/**
 * Whether a run of up stopped in the middle left a part of it, on MySQL:
 * the table, holding no row (db/migrations/README.md).
 * @param { import("knex").Knex } knex
 * @returns { Promise<boolean> }
 */
exports.is_made_in_part = async function (knex) {
    return await is_table_empty(knex, 'browser_marks');
};

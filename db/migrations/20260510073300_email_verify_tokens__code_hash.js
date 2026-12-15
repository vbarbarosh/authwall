/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
    await knex.schema.table('email_verify_tokens', function (table) {
        table.string('code_hash', 255).nullable().after('token_hash');
        table.integer('attempts').notNullable().defaultTo(0).after('code_hash');
    });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
    // MySQL drops the two columns in a statement each: a run of this down
    // stopped between them left code_hash alone.
    const is_attempts_left = await knex.schema.hasColumn('email_verify_tokens', 'attempts');
    await knex.schema.table('email_verify_tokens', function (table) {
        if (is_attempts_left) {
            table.dropColumn('attempts');
        }
        table.dropColumn('code_hash');
    });
};

/**
 * Whether a run of up stopped in the middle left a part of it, on MySQL:
 * its first column (db/migrations/README.md).
 * @param { import("knex").Knex } knex
 * @returns { Promise<boolean> }
 */
exports.is_made_in_part = async function (knex) {
    return await knex.schema.hasColumn('email_verify_tokens', 'code_hash');
};

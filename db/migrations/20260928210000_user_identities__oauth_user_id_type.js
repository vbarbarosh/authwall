// One account per OAuth provider per user (AW-24). Email identities are left
// out: connecting a provider may add its verified address next to the account's.
// MySQL has no partial index, so it indexes a generated column that is NULL
// for every other type; NULLs never collide in a unique index.

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
    if (knex.client.config.custom.name === 'mysql') {
        await knex.raw(`
            ALTER TABLE
                user_identities
            ADD COLUMN
                oauth_user_id INT UNSIGNED GENERATED ALWAYS AS (IF(type LIKE 'oauth\\\\_%', user_id, NULL)) VIRTUAL AFTER user_id,
            ADD UNIQUE INDEX
                user_identities_oauth_user_id_type_unique (oauth_user_id, type)
        `);
        return;
    }
    await knex.raw(`
        CREATE UNIQUE INDEX
            user_identities_oauth_user_id_type_unique
        ON
            user_identities (user_id, type)
        WHERE
            type LIKE 'oauth\\_%' ESCAPE '\\'
    `);
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
    if (knex.client.config.custom.name === 'mysql') {
        await knex.raw(`
            ALTER TABLE
                user_identities
            DROP INDEX
                user_identities_oauth_user_id_type_unique,
            DROP COLUMN
                oauth_user_id
        `);
        return;
    }
    await knex.raw(`
        DROP INDEX
            user_identities_oauth_user_id_type_unique
    `);
};

/**
 * Whether a run of up stopped in the middle left a part of it, on MySQL:
 * its first column (db/migrations/README.md).
 * @param { import("knex").Knex } knex
 * @returns { Promise<boolean> }
 */
exports.is_made_in_part = async function (knex) {
    return await knex.schema.hasColumn('user_identities', 'oauth_user_id');
};

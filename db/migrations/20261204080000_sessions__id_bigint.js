// A sessions row is written for each browser's first /auth/status, and
// rows are pruned while their ids never come back: an integer id ran out,
// and with it every new sign-in and sign-up. SQLite's ids are 64-bit
// already.

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
    switch (knex.client.config.custom.name) {
    case 'mysql':
        await knex.raw(`
            ALTER TABLE
                sessions
            MODIFY
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT
        `);
        break;
    case 'postgres':
        await knex.raw(`
            ALTER TABLE
                sessions
            ALTER COLUMN
                id TYPE BIGINT
        `);
        await knex.raw(`
            ALTER SEQUENCE
                sessions_id_seq
            AS
                BIGINT
        `);
        break;
    }
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
    switch (knex.client.config.custom.name) {
    case 'mysql':
        await knex.raw(`
            ALTER TABLE
                sessions
            MODIFY
                id INT UNSIGNED NOT NULL AUTO_INCREMENT
        `);
        break;
    case 'postgres':
        await knex.raw(`
            ALTER SEQUENCE
                sessions_id_seq
            AS
                INTEGER
        `);
        await knex.raw(`
            ALTER TABLE
                sessions
            ALTER COLUMN
                id TYPE INTEGER
        `);
        break;
    }
};

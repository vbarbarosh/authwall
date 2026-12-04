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
        await knex.raw('alter table sessions modify id bigint unsigned not null auto_increment');
        break;
    case 'postgres':
        await knex.raw('alter table sessions alter column id type bigint');
        await knex.raw('alter sequence sessions_id_seq as bigint');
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
        await knex.raw('alter table sessions modify id int unsigned not null auto_increment');
        break;
    case 'postgres':
        await knex.raw('alter sequence sessions_id_seq as integer');
        await knex.raw('alter table sessions alter column id type integer');
        break;
    }
};

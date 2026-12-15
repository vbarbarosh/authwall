// True when the table is there and holds no row: what a run of a migration
// that makes it, stopped in the middle, leaves. A table with rows is
// another app's, or ours in use, and is never taken for a part of one.
async function is_table_empty(knex, table)
{
    if (!await knex.schema.hasTable(table)) {
        return false;
    }
    return (await knex(table).first()) === undefined;
}

module.exports = is_table_empty;

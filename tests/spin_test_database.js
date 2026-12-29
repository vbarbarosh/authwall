const const_test_database = require('../src/helpers/const/const_test_database');

const MARK_TABLE = const_test_database.mark_table;

// The suites migrate, seed and empty the database they run on. They take
// only one they made, known by its mark, or an empty one, marked now. One
// holding tables without the mark is someone's data: the run stops before
// it changes a row (AW-105).
async function spin_test_database(db)
{
    if (await db.schema.hasTable(MARK_TABLE)) {
        return;
    }
    for (const table of ['knex_migrations', 'users']) {
        if (await db.schema.hasTable(table)) {
            const {filename} = db.client.config.connection ?? {};
            const name = filename ?? `the ${db.client.config.custom.label} database`;
            throw new Error(`Refused: ${name} holds the table "${table}" and no "${MARK_TABLE}", so the test suites did not make it. Name an empty database in AUTHWALL_DB, unset it for a temporary SQLite file, or delete a test file an older run left.`);
        }
    }
    // A key of its own: a node of a Galera cluster in strict mode, as
    // Percona XtraDB Cluster runs by default, refuses a write to a table
    // without one, and the run stopped at the row below. A mark made
    // before it has none, and stays: it is never written again.
    await db.schema.createTable(MARK_TABLE, function (table) {
        table.increments('id');
        table.datetime('created_at').notNullable();
    });
    await db(MARK_TABLE).insert({created_at: new Date()});
}

module.exports = spin_test_database;

const path = require('path');

// Within the turn of migrations_run_in_turn, on MySQL, a set row of knex's
// lock is one a run stopped in the middle of the migrations left: MySQL
// committed it with the first schema statement. The first pending migration
// is the one that run stopped in, half applied, or whole and not recorded.
// While the lock is still set, that migration's down takes back what is
// there, when its is_made_in_part finds a part of it; only then is the lock
// released, and log is given one line naming the migration taken back, or
// none. A run stopped before the release leaves the lock set, and the next
// one does the same again; a down that fails stops this run with the lock
// set, for a later one to try again. A migration without is_made_in_part
// is taken back by nothing, and its up runs as it is. With no lock left
// set, nothing is taken back: a table or a column of another app is never
// taken for a part of ours. A run killed after knex recorded a migration,
// before it freed the lock, points this at the next pending one, never
// begun: only another app's empty table, or a column, of a name it makes
// is then taken for a part of it (docs/deployment.md).
async function migrations_lock_left_release(db, log)
{
    const table = `${db.client.config.migrations.tableName}_lock`;
    if (!await db.schema.hasTable(table)) {
        return;
    }
    if ((await db(table).whereNot('is_locked', 0).first()) === undefined) {
        return;
    }
    const [pending] = await db.migrate.list().then(v => v[1]);
    const migration = (pending === undefined) ? undefined : require(path.resolve(pending.directory, pending.file));
    if ((migration?.is_made_in_part !== undefined) && await migration.is_made_in_part(db)) {
        await migration.down(db);
        await db(table).whereNot('is_locked', 0).update({is_locked: 0});
        log(`${table} was left set by a run stopped in the middle of the migrations: ${pending.file} taken back, released`);
        return;
    }
    await db(table).whereNot('is_locked', 0).update({is_locked: 0});
    log(`${table} was left set by a run stopped in the middle of the migrations: nothing to take back, released`);
}

module.exports = migrations_lock_left_release;

const migrations_lock_left_release = require('./migrations_lock_left_release');

// Every run that applies or rolls back the migrations holds the lock by name
// of the migrations while it works: the start (bootstrap_database.js),
// bin/migrate and bin/migrate-rollback. MySQL commits each schema statement
// of a migration at once, knex's lock with the first, so a run stopped in
// the middle leaves that lock set (AW-130). A lock by name, GET_LOCK, ends
// with the connection that holds it, a stopped run's too: it is taken here
// on a connection of its own, out of the pool, and that connection ends on
// every path. While a run holds it, no other run works on the migrations,
// and a set knex lock is one a stopped run left: what that run made is
// taken back and the lock released (migrations_lock_left_release.js), log
// given a line of it, before fn runs. A copy of an earlier version takes no
// lock by name: one applying migrations of its own beside a copy of this
// one, in a rollout of both, is not covered. PostgreSQL and SQLite roll
// knex's lock back with the migration: fn runs as it is, and so it does on
// a node of a Galera cluster (is_galera_node).
async function migrations_run_in_turn(db, log, fn)
{
    if (db.client.config.custom.name !== 'mysql') {
        return await fn();
    }
    if (await is_galera_node(db)) {
        return await fn();
    }
    const connection = await db.client.acquireRawConnection();
    try {
        await migrations_lock_by_name_get(db, connection);
        await migrations_lock_left_release(db, log);
        return await fn();
    }
    finally {
        await db.client.destroyRawConnection(connection);
    }
}

// A node of a Galera cluster, Percona XtraDB Cluster or MariaDB Galera
// Cluster, takes no turn and takes nothing back. Percona's default strict
// mode refuses GET_LOCK, so every start would stop at once; and on any
// Galera node a lock by name is that node's alone: a copy writing through
// another node would not see it, and could take back a migration still
// being applied. A start stopped there leaves knex's lock set, and the next
// start stops on it after its wait, as before. A MySQL group in which every
// server takes writes is not told apart: its lock by name is one server's
// too. SHOW VARIABLES is MySQL's own: the statement runs behind the check
// of the engine. Plain MySQL has no wsrep_on and answers no row.
async function is_galera_node(db)
{
    const [rows] = await db.raw('SHOW VARIABLES LIKE \'wsrep_on\'');
    return (rows[0]?.Value === 'ON');
}

// The lock by name of this database's migrations: GET_LOCK's names are the
// whole server's, of 64 characters at most. It is not waited for here: the
// start waits, as it waits for knex's lock, and bin/migrate stops. A copy
// whose host went down holds it until MySQL finds its connection gone; the
// start's message then names IS_USED_LOCK and KILL.
async function migrations_lock_by_name_get(db, connection)
{
    const name = await db.first(db.raw("LEFT(CONCAT('authwall_migrations:', DATABASE()), 64) AS name")).connection(connection).then(v => v.name);
    const taken = await db.first(db.raw('GET_LOCK(?, 0) AS taken', [name])).connection(connection).then(v => v.taken);
    if (taken !== 1) {
        throw Object.assign(new Error(`The lock by name ${name} is held: another run is applying or rolling back the migrations`), {name: 'MigrationsLockByNameHeld', lock_name: name});
    }
}

module.exports = migrations_run_in_turn;

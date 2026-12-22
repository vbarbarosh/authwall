Rules for naming migrations:

{timestamp}_{table}
    Use when creating a new table.

{timestamp}_{table}__{column}
    Use when adding a new column to an existing table.
    Also use this format when adding several related columns,
    but one column is clearly the main one and the others only
    store metadata for it.

{timestamp}_{table}__{short_description}
    Use when adding several columns to a table and there is no single
    obvious "main" column.

Related columns should be kept together. In most cases, added columns
should explicitly specify which existing column they should be added after.

A migration can run again after a run of it stopped at any statement.
MySQL commits each statement at once, so a run stopped between two
statements of a migration, or after its last one but before knex records
it, leaves the migration half applied and still pending, and knex's lock
set: the first statement committed the lock too. A run MySQL refuses a
statement leaves the same: knex frees its lock then, and
`src/helpers/migrations_run_in_turn.js` sets it again, unless the part was
there before that run. The next run, the start,
`bin/migrate` or `bin/migrate-rollback --yes`, holds the lock by name of
the migrations and finds knex's lock set: the first pending migration is the
one the stopped run was in (`src/helpers/migrations_lock_left_release.js`).
While knex's lock is still set, it asks that migration's `is_made_in_part`
whether a part of it is there, runs its `down` if so, and only then
releases the lock. Then the migrations run as written. A node of a Galera
cluster takes no lock by name and takes nothing back
(`src/helpers/migrations_run_in_turn.js`).

A migration that makes a table, or adds columns, exports the check:

    exports.is_made_in_part = async function (knex) {
        return await is_table_empty(knex, 'users');
    };

    exports.is_made_in_part = async function (knex) {
        return await knex.schema.hasColumn('users', 'entered_at');
    };

A table counts when it is there and holds no row (`db/is_table_empty.js`):
a table with rows is another app's, and the migration stops the start on
it, as it always did. Columns count by the first one `up` adds. So `down`
takes back any part of `up`, not only the whole of it; and a run of `down`
stopped between two of its statements leaves the check true and the rest
for the next run: it drops what the check looks at last, and looks before
it drops anything else that may be gone already. A migration that only
changes what is there, and gives the same result when run twice, needs no
check: its `up` runs again.

`tests/api/stories/start_stopped_mid_migration_comes_up_next_time.test.js`
kills a start at each statement of the newest migration, and on MySQL the
start after it at each statement of that migration's `down`, on every
engine CI runs: a new migration written without this rule fails it on
MySQL.

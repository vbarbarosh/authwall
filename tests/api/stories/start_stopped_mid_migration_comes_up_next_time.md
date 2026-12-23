# Start stopped mid-migration comes up next time

Ann upgrades Authwall on Kubernetes, with MySQL.
The new version has a migration that takes a while on her data.
Her liveness probe asks `/auth/health`, which answers only once the
migrations are done, and kills the start in the middle of one.
Kubernetes starts it again.

Omar's MySQL administrator gives Authwall's user every right but `ALTER`.
The first start makes the `users` table, is refused its keys and stops.
The administrator grants it, and Omar starts Authwall again.

## Expected

The next start comes up by itself and answers `/auth/health`.
On MySQL it writes "[migrations_lock_released] ⚠️ knex_migrations_lock
was left set by a run stopped in the middle of the migrations:
20260313193224_users.js taken back, released", naming the migration.
The migration it stopped in is applied whole, as on a start never stopped:
nothing to run by hand.
The same holds wherever the start was stopped:
between two statements of a migration that adds columns,
between a new table and its keys,
after a migration's last statement, before knex records it,
and at any statement of the newest migration, whichever it is.
On PostgreSQL and SQLite the stopped start leaves its lock unset,
and the next start comes up as well.

Omar's next start comes up too, as if his first had been refused nothing.
Started again before the grant, it stops on the missing right each time,
not on the table it made itself.
The same holds for an upgrade refused in the middle of a migration
that adds a column to a table with accounts in it:
once what refused it is gone, the next start comes up, every account kept.

A start stopped again while it takes the migration back,
before the drop or after it, before the lock is released,
leaves the lock set: the start after it comes up.
For the newest migration, the start after a stopped one is stopped
at each statement of that migration's `down`, and the next comes up;
one that only changes rows is rolled back whole, with nothing to take
back.

A start that fails while it takes the half-made migration back,
here on a table that points at the half-made `users`,
stops with knex's lock still set; once that table is gone,
the next start takes the migration back and comes up.

Ann's database also holds another app's `users`, empty, and no
Authwall table yet. The start stops, saying the table already
exists, as it always did, and so does the one after it,
and her table is left as it was.

Ann's other cluster runs Percona XtraDB Cluster. On an empty database
there the start comes up, and `bin/migrate-rollback --yes` and `bin/migrate`
run.
A start stopped midway there is left as before.

## Why

The start applies each migration in a transaction of knex's,
which first sets knex's lock, a row of `knex_migrations_lock`.
MySQL commits each schema statement at once, the lock with the first:
a start stopped in the middle left the lock set,
and its migration half applied and not recorded.
The next start waited a minute and stopped, naming the lock;
released by hand, the lock let the next start
meet the column the stopped one had added: "Duplicate column name".
Each start on MySQL now holds a lock by name, `GET_LOCK`,
while it applies migrations, and so do `bin/migrate` and
`bin/migrate-rollback`; MySQL ends it with the connection,
so a stopped start's goes with it.
Under it no other run works on the migrations,
and a set row of knex's lock is a stopped run's:
the first pending migration is the one it stopped in.
While the lock is still set, that migration's `is_made_in_part`
says whether a part of it is there; its `down` takes it back,
and only then is the lock released (`db/migrations/README.md`).
A start stopped before the release leaves the lock set,
and the next one does the same again.
With no lock left set, nothing is taken back:
a table of the same name is another app's.
A start MySQL refused midway freed knex's lock itself, and its part stayed:
every start after it stopped on "Table 'users' already exists".
It now leaves the lock set when it made a part of the migration,
and not when that part was there before it.
PostgreSQL and SQLite roll the whole migration back, the lock with it.
The newest migration is killed at each of its own statements,
and its `down` at each of its own,
so one written without the rule fails here.
Percona XtraDB Cluster refuses `GET_LOCK` in its default strict mode,
so every start stopped at once, saying so (errno 1105).
On any node of a Galera cluster a lock by name is that node's alone:
a copy writing through another node would not see it,
and could take back a migration still being applied.
There no lock by name is taken, and nothing is taken back.

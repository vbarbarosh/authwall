# Second copy waits for the migrations

Ann runs two copies of Authwall on one database, as a recipe shows.
She starts them together on an empty database.
On another host, a new copy starts while an old one applies a migration.
On a third, a copy applies a migration for more than a minute.

## Expected

A copy that finds the lock held waits, and comes up once it is let go.
So does one that finds a table of knex's own made a moment before,
and, on PostgreSQL, one whose create meets the other copy's at once.
It says "⏳ Another copy is applying migrations (attempt 1/60)".
A lock still held after 60 s stops the start, naming it and its release:
"The migrations lock is still held after 60 s:
another copy is applying migrations,
or one stopped in the middle of them;
once no other copy is starting,
release it with UPDATE knex_migrations_lock SET is_locked = 0".
On MySQL the lock waited for is the lock by name the copy at work holds;
held after 60 s, it stops the start:
"The migrations lock is still held after 60 s:
another copy is applying migrations,
so start this one again once that one is up;
with no other copy running,
MySQL still keeps the connection of one that went down:
SELECT IS_USED_LOCK('authwall_migrations:authwall') gives its id,
and KILL with that id ends it".
A lock table of two rows, as two copies made it,
is cut to its first row, and the start comes up, saying
"🔧 knex_migrations_lock had 2 rows, made by two copies at once:
kept the first".

## Why

The start applies each pending migration under knex's lock,
a row of `knex_migrations_lock`,
and makes knex's two tables when it finds them missing.
MySQL commits the lock at once, so another copy finds it held.
Two copies that both find a table missing both make it.
The start now waits on either, every second,
as it waits for the database to answer.
PostgreSQL refuses the second of two creates at once in its catalog,
the name of the table's row type or of its id's sequence taken,
or says that row type already exists,
when the first create ends between the second's look at the table's name
and its look at the type's:
the start takes each answer for the other copy's table.
Any other error of a migration stops it as before.
On MySQL every start first takes a lock by name, as `bin/migrate` and
`bin/migrate-rollback` do, which MySQL ends with its connection: two
copies take turns on it, and a set row of knex's lock is one a stopped
run left, which the start releases
(`start_stopped_mid_migration_comes_up_next_time.md`).
PostgreSQL and SQLite roll a stopped start's lock back,
so a row still set after the wait is a copy's at work, or one set by hand.
A node of a Galera cluster takes no lock by name:
there a row still set may be one a stopped start left.
knex makes the lock row when it finds the table empty,
so two copies that find it so at once make two,
and knex then never takes the lock.
Only in a table of one row can a copy hold it,
so the rows after the first can go.

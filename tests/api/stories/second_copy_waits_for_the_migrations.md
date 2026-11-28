# Second copy waits for the migrations

Ann runs two copies of Authwall on one database, as a recipe shows.
She starts them together on an empty database.
On another host, a new copy starts while an old one applies a migration.
On a third, a start was stopped in the middle of the migrations.
The lock it took is still set.

## Before

Run on `c60fb34`, four copies started together on an empty database,
ten times on each engine.
On MySQL 8, 30 of the 40 stopped, three of the four every time,
on "MigrationLocked: Migration table is already locked"
or on "Table 'knex_migrations' already exists".
On PostgreSQL 17, 2 of the 40 stopped,
on `relation "knex_migrations" already exists`.
On SQLite all 40 came up.
Two copies on MySQL 5.7: the second stopped in 3 of 3, both once.
A start that found the lock held by another copy stopped at once;
only a restart policy brought it back.

Run on `e3be5de`: CI #75 failed the four copies on SQLite,
each stopping after 60 s on a lock nobody held,
and four copies on one CPU did so here in 1 run of 10.
Two copies had each made knex's lock row, both finding the table empty.
knex takes the lock only when one row changes;
two changed each time.
Two lock rows made on purpose stopped every start, on every engine,
and the UPDATE the message names did not release them.

## Expected

A copy that finds the lock held waits, and comes up once it is let go.
So does one that finds a table of knex's own made a moment before.
It says "⏳ Another copy is applying migrations (attempt 1/60)".
A lock still held after 60 s stops the start, naming it and its release:
"The migrations lock is still held after 60 s:
another copy is applying migrations,
or one stopped in the middle of them;
once no other copy is starting,
release it with UPDATE knex_migrations_lock SET is_locked = 0".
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
Any other error of a migration stops it as before.
A lock a stopped start left is set for good, so the wait ends.
On MySQL that start may have left its migration half applied (AW-130):
released, the lock lets the next start meet it.
knex makes the lock row when it finds the table empty,
so two copies that find it so at once make two,
and knex then never takes the lock.
Only in a table of one row can a copy hold it,
so the rows after the first can go.

# Second copy waits for the migrations

Ann runs two copies of Authwall on one database, as a recipe shows.
She starts them together on an empty database.
On another host, a new copy starts while an old one applies a migration.
On a third, a start was stopped in the middle of the migrations.
The lock it took is still set.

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
the name of the table's row type or of its id's sequence taken:
the start takes either answer for the other copy's table.
Any other error of a migration stops it as before.
A lock a stopped start left is set for good, so the wait ends.
On MySQL that start may have left its migration half applied (AW-130):
released, the lock lets the next start meet it.
knex makes the lock row when it finds the table empty,
so two copies that find it so at once make two,
and knex then never takes the lock.
Only in a table of one row can a copy hold it,
so the rows after the first can go.

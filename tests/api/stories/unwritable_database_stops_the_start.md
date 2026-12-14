# Unwritable database stops the start

Ann runs Authwall from a volume another user owns: the SQLite file, or
the folder it sits in, is read-only to Authwall. On another host it runs
on MySQL or PostgreSQL as a user granted `SELECT` only, or on a database
made read-only. The schema is there already, and no seed users are set.

## Expected

The start stops at once with a non-zero exit, on a line that names what
cannot be written and never a password: "AUTHWALL_DB: the SQLite file
/data/db.sqlite3 cannot be written (check its owner and mode, and its
folder's)", or "AUTHWALL_DB: user ro cannot write to database authwall
(check its grants, and that the database is not read-only)". A database
Authwall can write starts as before, and nothing of the check is left in
it.

A SQLite file that is not there yet is made by the start. Where its folder
is read-only, another user's or missing, as a path beside the data folder
is in the Docker image, the start stops the same way: "AUTHWALL_DB: the
SQLite file /app/side.sqlite3 cannot be made (check that its folder is
there, and the folder's owner and mode)".

## Why

A database that can be read but not written answers every read the start
makes, so nothing failed until a person signed in. Before the migrations,
the start writes the migrations' lock row and takes the write back
(`assert_database_writable`); a write the database refuses stops the
start, as a mistyped URL does. It ran after the migrations, so a
migration still to apply met the refusal first and printed the driver's
error. A new database has no lock row yet, and the check steps aside.
Only a refusal is named so: a busy file or a lost connection stops the
start with its own error.

A new SQLite file is made before anything is read, readable by its owner
only. A folder that refused it stopped the start on Node's own error, which
named neither the setting nor what to check.

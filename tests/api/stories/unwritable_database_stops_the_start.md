# Unwritable database stops the start

Ann runs Authwall from a volume another user owns: the SQLite file, or
the folder it sits in, is read-only to Authwall. On another host it runs
on MySQL or PostgreSQL as a user granted `SELECT` only, or on a database
made read-only. The schema is there already, and no seed users are set.

## Before

Run on `2b5f87f`: each one started, `/auth/health` answered 200 and the
sign-in page loaded; every sign-in then answered 500, a bare "An error
occurred [req_…]" page, since its session could not be written. Seen for
a read-only file and a read-only folder on SQLite, a `SELECT`-only user
on MySQL 8, and a `SELECT`-only role and a read-only database on
PostgreSQL 17. A fresh database already stopped the start: SQLite could
not make its file, MySQL its first table.

## Expected

The start stops at once with a non-zero exit, on a line that names what
cannot be written and never a password: "AUTHWALL_DB: the SQLite file
/data/db.sqlite3 cannot be written (check its owner and mode, and its
folder's)", or "AUTHWALL_DB: user ro cannot write to database authwall
(check its grants, and that the database is not read-only)". A database
Authwall can write starts as before, and nothing of the check is left in
it.

## Why

A database that can be read but not written answers every read the start
makes, so nothing failed until a person signed in. After the migrations,
the start writes the migrations' lock row and takes the write back
(`assert_database_writable`); a write the database refuses stops the
start, as a mistyped URL does. Only a refusal is named so: a busy file or
a lost connection stops the start with its own error.

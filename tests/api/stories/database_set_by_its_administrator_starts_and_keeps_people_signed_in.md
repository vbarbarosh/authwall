# Database set by its administrator starts and keeps people signed in

Omar runs Authwall on the company's database server, set up by its
administrator for every app on it: a MySQL server with
`NO_BACKSLASH_ESCAPES` in its `sql_mode`, or with its messages in German
(`lc_messages = de_DE`), or a MySQL 8 that restarted in the night, with
no TLS between Authwall and it; a PostgreSQL database with
`DateStyle = 'SQL, DMY'`, or with `standard_conforming_strings = off`.
He starts four copies of Authwall at once on an empty database. Nina
signs up.

## Expected

Every copy starts and answers its health check. Nina is signed in, on
this page and the next. Authwall's own connections set what it reads and
writes by; the server, the database and the role keep their settings for
every other app.

## Why

With `NO_BACKSLASH_ESCAPES` the server kept the backslash mysql2 puts
before a quote: every session was saved as `{\"csrf_token\":…}` and could
not be read back. With a `DateStyle` other than ISO the server sent dates
as `03/12/2026 03:34:05 UTC`, which node-postgres reads as null: a
session's deadline counted from 1970. Either way Nina landed on sign-in
again, every time, while the health check answered 200.

With `standard_conforming_strings` off, the backslash in a string of the
migrations' SQL escaped its closing quote, and the start stopped. From
PostgreSQL 19 on the setting is always on.

A copy that finds knex's table made by another copy that moment waits for
it. It knew the case by the words "already exists", and a server that
speaks German says "bereits vorhanden": the copy stopped. It now reads the
error's code, the same in every language; SQLite, whose words are English
only, keeps the words.

MySQL 8 keeps the passwords it has checked in a cache, empty after a
restart. An account's first sign-in then is the whole exchange: the
server sends its public key and the client sends the password under it.
From 3.26 mysql2 takes a key that came without TLS only when told to,
and Authwall did not start. `knexfile.js` tells it to, as every earlier
mysql2 did by itself.

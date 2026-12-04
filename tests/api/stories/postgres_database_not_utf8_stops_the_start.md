# PostgreSQL database not in UTF8 stops the start

Omar points Authwall at a PostgreSQL database the company's server made in
LATIN1, its default there. Authwall starts, answers its health check and
signs people in. Nina saves her name, `Анна 🙂`, on her profile.

## Expected

The start stops before it makes a table, naming the database, its
encoding and the way out: "AUTHWALL_DB: database authwall is in LATIN1,
and Authwall needs UTF8: make one with CREATE DATABASE … ENCODING 'UTF8'
LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0, and move the data over as
docs/deployment.md says". A database in SQL_ASCII stops it the same; one
in UTF8 starts as before.

## Why

PostgreSQL keeps text in the encoding the database was made with.
LATIN1 has no Cyrillic, no emoji, no `€`: Nina's save answered
"An error occurred". SQL_ASCII keeps any bytes but counts a column's
length in them, so a name of 100 `€`, which the form takes, did not fit
the 255 of its column and answered the same. Omar learnt of it from
Nina, days after the start that could have told him.

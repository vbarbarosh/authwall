# App refuses the test suites' database

Ben runs the test suites with `AUTHWALL_DB` naming a database, then starts
Authwall on that same database for his team, seeding three users.

## Expected

The start stops before it migrates or seeds anything, naming the database
and the `test_database_mark` table the suites left in it, and asks for an
empty database.

## Why

The suites take back a database that holds their mark and empty its
tables, and an e2e run seeds `foo:foo` and signs up accounts with known
passwords. The app started there as on any other database: it served those
accounts, and its own users were gone after the next run (AW-129). Only
the suites' own harnesses start it there now: the API harness, the e2e
server, and `tests/start_on_test_database.js` for a test that starts it in
a process of its own; each says so in that process.

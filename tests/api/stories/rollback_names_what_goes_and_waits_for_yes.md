# Rollback names what goes and waits for --yes

Ann ran `bin/migrate` on the database `AUTHWALL_DB` names, the server's
own: it applied every migration in one batch. Before an upgrade she runs
`bin/migrate-rollback` to see what it would take back.

## Expected

It names the database, then the migrations of the latest batch, the last
applied first, and says it rolled nothing back and how to: with `--yes`.
It exits 1, and the database is as it was. `bin/migrate-rollback --yes`
rolls the batch back. With nothing to roll back it says so and exits 0,
`--yes` or not; any other argument is refused with its usage, and nothing
changes. A SQLite file that is not there is refused, and none is made.

## Why

It rolled back as it started, with no question: on a database
`bin/migrate` made, the latest batch is every migration, so one run
dropped every table with its rows, on the database the server runs on.

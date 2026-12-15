# A long retention period prunes on every database

Ann keeps what ended for good, as far as she can tell: `ended_days:
1000000` in `config/settings.yaml`, some 2,700 years, and the sign-in
history for a year, `history_days: 365`. Her Authwall runs on MySQL. Bea
keeps the history for ten thousand years, `history_days: 3650000`, on
PostgreSQL; Cid writes a billion days, on SQLite.

## Expected

The prune at the start and every hour after goes on as with any other
period: what a long period covers stays, however old, and the other kind
goes by its own period. Ann's sessions ended two days ago stay, and her
sign-in history and day logs older than a year go; Bea's history and day
logs stay, and her sessions ended two days ago go. Nothing is reported.

## Why

A period is counted back from now, and a long one reached past the first
date the database takes: MySQL refused a cutoff 800,000 days back,
PostgreSQL one 2,500,000 days back, and past 100,000,000 days before 1970
there is no date at all. Every prune threw where it met the period, and
the error was reported every hour; Ann's long `ended_days` stopped it
before the history and the day logs, and hers were never deleted again.
A cutoff now stops at 1000-01-01, the first day all three take, and no
record is older.

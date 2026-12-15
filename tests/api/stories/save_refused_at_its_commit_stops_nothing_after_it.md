# Save refused at its commit stops nothing after it

Authwall runs on SQLite. Ann saves her name on her profile while another
program, a backup or a report, reads the database file for more than five
seconds. SQLite refuses her save as it commits it: the file is busy. The
test reaches the same refusal by a foreign key the database checks at the
commit. A moment later Bob signs in.

## Expected

Ann is told her save failed, and her name stays as it was. Bob is signed
in, and so is everyone after him.

## Why

SQLite keeps a transaction open when it refuses its COMMIT. knex rejects
the transaction and sends no ROLLBACK, and the one connection Authwall
holds to the file went back to its pool inside it (AW-210). Every sign-in
after Ann's save answered "An error occurred", since a transaction could
not begin inside another; what was written meanwhile was never committed,
and other programs found the file locked, until Authwall restarted. The
pool now checks a connection before it hands it out: one still inside a
transaction is closed, which rolls the transaction back, and another is
opened.

PostgreSQL ends a transaction whose COMMIT it refuses, and the story runs
there unchanged. MySQL has no check that waits for the COMMIT.

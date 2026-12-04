# E2e run starts on a database of its own

Ben runs `npm run test:e2e` again and again through a working day, with
`AUTHWALL_DB` unset, on a machine busy with other work. Most tests sign
in as the seeded user `foo`, and many leave that session signed in.

## Expected

Each run starts on a SQLite file of its own in the temporary folder: its
workers and its server share it, and it is gone when the run ends. A run
starts with the seeded user alone, whatever ran before it. An exported
`AUTHWALL_DB` names the database the run takes, which is kept as it is.

## Why

Every run shared one file, `authwall-e2e.sqlite3`, kept between runs, and
each left its users, codes and sessions in it. After a day of runs `foo`
had about 1,800 live sessions: every status answer listed them all, and
the sessions view laid out every row when it opened. On a busy machine
Firefox and WebKit took longer than a test's five seconds, and a test
passed or failed by how many runs came before it (AW-150).

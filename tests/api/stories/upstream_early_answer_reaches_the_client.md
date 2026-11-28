# Upstream early answer reaches the client

Ann's app refuses an upload over its limit before reading it, as nginx's
`client_max_body_size` does: it answers `413` with "too big" and closes
the connection. Bea, behind Authwall, uploads a 5 MB photo to the app's
public `/upload/photo`.

## Before

Run on `c60fb34`: Bea got `502` "Upstream service unavailable", 3 runs
of 3, and Authwall logged `[proxy_error] write EPIPE`. A 1 KB or a 100 KB
upload got the app's `413`. Authwall went on writing the upload into the
connection the app had closed; the failed write took that connection
down with the app's answer still unread in it, and the error became the
502.

Run on `d650e52`, which sent each part of the upload only once Authwall
had read what the app sent back: CI #72 failed the story on SQLite and
MySQL 8, Bea getting `502`. Here ten uploads at once, to an app that
answers `413` and closes the connection without saying so, got `502` for
7 to 10 of the ten in each of 20 runs, pinned to two CPUs beside two
other suites. The app's answer and its close came between Authwall's
read and its next write, and the failed write still took the answer
down.

## Expected

Bea gets the app's own `413` "too big", and Authwall logs no proxy
error, as does each of ten uploads sent at once to an app that closes
without saying so. An app that reads the upload first and answers `413`
is passed on as before, an app that reads the upload whole gets every
byte of it, and an app that closes without an answer is still a `502`,
at once.

## Why

A refused upload is told as refused, in the app's words, not as an app
that is down. A write the app refused, having answered and closed, is
taken as done: Authwall keeps the connection and reads on, and the
answer the app sent before it closed is in it, whenever the close came.
Then no more of the upload is sent. An app that closed without an answer
leaves nothing to read, and the read finds the connection closed.

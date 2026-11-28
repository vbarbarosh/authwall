# Upstream early answer reaches the client

Ann's app refuses an upload over its limit before reading it, as nginx's
`client_max_body_size` does: it answers `413` with "too big" and closes
the connection. Bea, behind Authwall, uploads a 5 MB photo to the app's
public `/upload/photo`.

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

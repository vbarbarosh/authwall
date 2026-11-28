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

## Expected

Bea gets the app's own `413` "too big", and Authwall logs no proxy error.
An app that reads the upload first and answers `413` is passed on as
before, and an app that reads the upload whole gets every byte of it.

## Why

A refused upload is told as refused, in the app's words, not as an app
that is down. Authwall sends each part of the upload only once it has
read what the app has sent back, so the app's answer arrives first, and
then no more of the upload is sent.

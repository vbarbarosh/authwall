# Upstream pointing at Authwall itself answers at once

Ann runs Authwall in a container and sets `AUTHWALL_UPSTREAM_URL` to
`http://localhost:3000`, the address she opens it at from her machine.
Inside the container `localhost` is Authwall itself, so every request it
passes on comes back to it. Bea opens a public page, `/pub/x`.

## Before

Run on `6bb361b`, the upstream at Authwall's own address: the start
went on and `/auth/health` answered 200. Bea's request was not answered
within 3 seconds; in those 3 seconds the process went from 23 open files
to 10,673, and its memory grew past 390 MB, each pass making another.

## Expected

The start stops, naming the setting: "AUTHWALL_UPSTREAM_URL
http://127.0.0.1:3000 is Authwall's own address, where it listens: give
the app's address; in a container localhost is Authwall itself". An
upstream that reaches Authwall under another name, which the start
cannot tell, is caught at the first request: it comes back carrying a
token this Authwall set, and is answered `508 Loop Detected`, naming the
setting. An upstream that is another server answers as before.

## Why

A wrong upstream is one of the commonest mistakes in Docker, and it
turned one visit into a flood inside one process behind a health check
that said OK. The token is made anew at every start and overwritten on
every request a client sends, so no client can make a request look
looped.

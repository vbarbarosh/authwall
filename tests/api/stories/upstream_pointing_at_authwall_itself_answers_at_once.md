# Upstream pointing at Authwall itself answers at once

Ann runs Authwall in a container and sets `AUTHWALL_UPSTREAM_URL` to
`http://localhost:3000`, the address she opens it at from her machine.
Inside the container `localhost` is Authwall itself, so every request it
passes on comes back to it. Bea opens a public page, `/pub/x`.

## Expected

The start stops, naming the setting: "AUTHWALL_UPSTREAM_URL
http://127.0.0.1:3000 is Authwall's own address, where it listens: give
the app's address; in a container localhost is Authwall itself". An
upstream that reaches Authwall under another name, which the start
cannot tell, is caught at the first request: it comes back carrying a
token this Authwall set, and is answered `508 Loop Detected:
AUTHWALL_UPSTREAM_URL points at Authwall itself`. Neither Bea's answer
nor the log line shows the setting's value, so a password the URL holds
stays hidden. An upstream that is another server answers as before.

## Why

A wrong upstream is one of the commonest mistakes in Docker, and it
turned one visit into a flood inside one process behind a health check
that said OK. The token is made anew at every start and overwritten on
every request a client sends, so no client can make a request look
looped. The 508 goes to whoever opened the page, so it names the
setting, never its value.

# Error answers come from the one handler

Dan adds a route to Authwall. Where its check fails, he writes
`res.status(403).send('Not yours')`, as he did in other projects.

## Expected

The tests fail on his line, naming it and the way: throw the error
where its condition is checked, and `error_handler` answers it. The
answers written past the handler today are listed by file, each with
the comment above it that says why: the handler itself, the link
pages asking whether a link would work now, the sidecar's bodiless 401
and 403, and the two notices that send a person on to sign in or to
confirm their address.

## Why

An answer written by hand never reaches the handler's log line or
Sentry, and its sentence follows no class. Each one was moved to the
handler a card at a time; without a guard, the next one comes back
unseen.

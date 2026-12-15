# Refused trim stops nothing

A flood left Ben's Authwall one stranger's session past the cap, and his
database refuses deleting a stranger's session: a trigger here, a lock,
a lost connection or a cluster that refuses the statement elsewhere. He
starts Authwall with Sentry on, and again with it off.

## Expected

Authwall starts, and a few seconds after the refused trim it still runs
and answers, with Sentry on or off. Ben's log has the refusal, with its
stack, and his Sentry, when on, an event for it. The next minute tries
again.

## Why

The trim runs past any request, so no error handler answers its error.
Thrown, it would stop the start; with Sentry on, Sentry would hear of it
and the log would not. It is caught and reported as the hourly prune's
is. The trim at the start and the trim of every minute after are the
same function, so one refused trim at the start shows what a refused one
does at any minute.

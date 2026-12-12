# Sentry adds nothing to the requests Authwall sends

Ben runs Authwall with Sentry on, in front of his shop. Ann opens a page
of the shop. Signed in, her page opens a WebSocket. Later she signs up
with her address, and her welcome mail goes to Ben's mail service.
Another day she signs in with Google, and Authwall asks Google who she
is. The shop's own pages run a Sentry of the shop's.

## Expected

The shop receives Ann's page request and her WebSocket's handshake with
no `Sentry-Trace` and no `Baggage` of Authwall's Sentry, the mail
service receives her mail without them, and so does Google each of the
two requests of her sign-in. The two headers the shop's own Sentry put
on a request in Ann's browser reach the shop as her browser sent them.
It is so with tracing off and with tracing on.

## Why

The Sentry SDK ties a request the process sends to its trace with two
headers, `sentry-trace` and `baggage`, and by default adds them to every
one: the requests Authwall passes to the app behind, and the ones it
sends to a sign-in provider and to the mail service. `baggage` names
Authwall's version, its Sentry environment and the public key of its
DSN, with tracing on the sampling too, and whoever received the request
read them. `tracePropagationTargets: []` in `init_sentry` names no host
to send them to.

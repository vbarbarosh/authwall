# Sidecars carry no socket and drop what the proxy drops

Olga runs her apps behind the nginx or the Caddy sidecar example, or the
nginx recipe: the gateway asks Authwall about each request and carries
the traffic itself. Mallory has an account there. From a page of a
sibling host she opens a WebSocket to Olga's app in Ann's browser; with
her own session she asks the app to switch to `h2c`, names `X-Auth-User`
in her `Connection` header, and sends `X-Auth-Role: admin`,
`X-Original-URL: /admin` and a `Forwarded` of her own making, and
`X-Forwarded-User: admin` and `X-Auth-Request-Email`, which an app moved
from behind oauth2-proxy reads. Later Olga puts a TLS terminator in
front of nginx, as the example's README says.

## Expected

No upgrade goes through either gateway, a WebSocket's or another: the
app gets a plain request, as behind Authwall's own proxy with WebSockets
off, and Caddy answers a `CONNECT` with 403. A header named in
`Connection` stays on the request to the app. The app gets none of the
headers Authwall's own proxy drops by their names, and behind Caddy no
`X-Auth-…` or `X-Forwarded-…` of a client's at all, the proxy's own
prefixes; nginx drops a header by its name alone, the `X-Forwarded-…`
and `X-Auth-…` names an app or another gateway uses among them, and its
files say so. The nginx example names the two lines that give
Authwall each client's own address behind a terminator.

## Why

Behind a gateway Authwall is not in the request's path: what its proxy
does to a request and to a socket is the gateway's to do. Run with real
Caddy and nginx, the examples as they were: through Caddy a socket
opened for a page of any origin and went on answering after the
sign-out, over HTTP/2 as well once Caddy offered sockets there; after
an upgrade to `h2c` the app read a second request, with an `X-Auth-User`
of the client's making, that no gateway looked at; `X-Auth-User` named
in `Connection` never reached the app. nginx did none of the three.
Both passed the app a client's `X-Auth-Email`, `Forwarded`,
`X-Original-URL` and `X-Client-IP`, and her `X-Forwarded-User` and
`X-Forwarded-Prefix`; nginx her `X-Auth-Request-Email` too; behind a terminator Authwall kept
the terminator's address for every sign-in. nginx and Caddy cannot run
in this suite, so its test reads their configs and holds the names they
drop to the list in Authwall's proxy.

# Header settings that frame a request stop the start

Ann copies `AUTHWALL_SET_HEADERS=Content-Length=0` from a forum answer,
or adds `Connection` to `AUTHWALL_UNSET_HEADERS` for a reason she half
remembers. Mallory posts to a public page of the app, her body itself a
request: `GET /private/admin` with `X-Auth-User: admin`.

## Expected

The start stops when either setting names a header that frames the
request or carries its connection: `Content-Length`,
`Transfer-Encoding`, `Connection`, `Keep-Alive`, `Upgrade`, `TE`,
`Trailer`, `Proxy-Connection` and the WebSocket handshake's
`Sec-WebSocket-*`, in any case or underscore spelling. It names the
entry by its number, never its text, as the parser's other errors do.
An ordinary header loads as before.

## Why

Authwall and Node set these for each request; one set or taken away for
every request cannot be true of each, and the app trusts what arrives
through Authwall. `X-Auth-User` itself is refused as well
(`x_auth_user_in_a_header_setting_stops_the_start.md`).

# Sidecar answers the check of a WebSocket

Ann's team chat stands behind a gateway of her company's own, Caddy,
which asks `/auth/sidecar` about every request.
The chat opens a WebSocket at `/realtime`.
Caddy passes the handshake's headers on with its question,
`Upgrade: websocket` too.
Authwall runs with `AUTHWALL_WEBSOCKETS` on or off.

## Expected

Ann is signed in: the question about her WebSocket gets the answer her
page gets, `200` with her `X-Auth-User`, and the chat connects.
A guest's gets `401` with the way to sign-in, as a page of the app does.
The setting changes neither.

## Why

With `AUTHWALL_WEBSOCKETS` on, every request asking for a WebSocket went
to the handler that opens one to the app,
and that handler answers `404` to anything under `/auth/`.
The question was taken for a WebSocket of Authwall's own:
Caddy got `404` for each one, and the chat never connected.
With the setting off, the question was answered.

# Request with Expect gets every header rule

Authwall runs in proxy mode. The operator pins `X-Role=viewer` and a shared
secret with `AUTHWALL_SET_HEADERS`, and drops `Remote-User` with
`AUTHWALL_UNSET_HEADERS`. A client sends its own `X-Forwarded-For`,
`X-Real-IP`, `Forwarded`, `X-Original-URL`, `X-Role: admin` and
`Remote-User: admin`, and adds `Expect: 100-continue`, as curl and .NET
clients do by themselves on a large body.

## Expected

A request with `Expect: 100-continue` reaches the app exactly as the same
request without it, over HTTP and over a WebSocket upgrade, signed in or
anonymous: `X-Auth-User` set, the session cookie and the client's forwarded
headers gone, the operator's headers set and dropped. The app is not sent
`Expect`: Node has already answered it.

## Why

Authwall changed the outgoing headers in the proxy library's `proxyReq` and
`proxyReqWs` events. httpxy does not emit `proxyReq` for a request with
`Expect`, and on an upgrade `proxyReqWs` comes once Node has already written
the headers, so every rule was skipped or failed. The rules are now applied
to the request's own headers before the proxy is called, the Host of direct
mode with them, in the order `docs/config.md` describes.

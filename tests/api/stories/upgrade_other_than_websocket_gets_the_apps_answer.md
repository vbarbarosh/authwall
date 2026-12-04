# Upgrade other than WebSocket gets the app's answer

Ann runs Authwall with `AUTHWALL_WEBSOCKETS=on` in front of her app.
Her Java service calls the app's API with a personal access token.
Java's HttpClient asks for HTTP/2 over `http://` with `Upgrade: h2c`,
as `curl --http2` does.
The call is closed unanswered.
An anonymous call on a public path is refused `401`.
With WebSockets off, the app gets the call still asking it to switch:
an app that serves WebSockets answers `400` "Invalid Upgrade header",
one that speaks h2c `101`.

## Expected

The call gets the app's page, with WebSockets on and off,
with a token and anonymous on a public path.
The app gets it as a plain request:
no `Upgrade`, no `HTTP2-Settings`, no `Connection` of the caller's.
A header the caller names in `Connection` goes with it,
but never one Authwall sets:
`X-Forwarded-For`, `X-Auth-User` or one of `AUTHWALL_SET_HEADERS`.
A WebSocket still opens with WebSockets on.
With WebSockets off, a WebSocket gets the app's answer at once,
where it hung until the client gave up.

## Why

Every Upgrade went to the WebSocket handler,
which takes only a GET asking for a WebSocket.
Authwall also passed the caller's connection headers on to the app,
asking it to switch a connection Authwall answers as plain HTTP.
Now only a WebSocket goes to the handler,
and any other upgrade is a plain request (RFC 9110, 7.8).
The caller's connection headers stay with Authwall (RFC 9110, 7.6.1),
as the app's already did.

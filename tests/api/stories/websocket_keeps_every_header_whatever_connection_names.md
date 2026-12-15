# WebSocket keeps every header whatever Connection names

Olga runs Authwall in proxy mode in front of Caddy, which routes her
chat app and trusts `X-Auth-User` and `X-Forwarded-For` from Authwall
alone. Caddy, as a proxy does, takes off a request every header its
`Connection` names. Mallory, signed in, opens the chat's WebSocket by
hand and names `X-Auth-User`, `X-Forwarded-For` and a header the
operator sets for the app in `Connection`, beside a header of her own,
`Keep-Alive` and `Proxy-Connection`.

## Expected

The upgrade leaves Authwall with `Connection: Upgrade` and nothing else
in it, and `Upgrade: websocket`. The chat gets Mallory's socket with
her `X-Auth-User`, the address Authwall resolved and the operator's
header, as over HTTP. Her `Keep-Alive`, `Proxy-Connection` and the
header she named stay with Authwall. `Host` and the handshake stay
whatever she names.

## Why

Over HTTP Authwall keeps back what the caller's `Connection` names
(RFC 9110, 7.6.1) and Node writes the app connection's own. An upgrade
went on with the caller's `Connection` as written, and the headers it
named with it. A next hop that honours it, as Caddy does over HTTP,
takes `X-Auth-User` and `X-Forwarded-For` off: the chat would get
Mallory's socket as a guest's, from Authwall's own address, apart from
her account and her address in its logs and its limits.

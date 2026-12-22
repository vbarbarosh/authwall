# IPv4 client keeps its address when Authwall listens on IPv6

Olga runs the image, which listens on `::`, every IPv6 and IPv4 address
of its container at once. Ann, whose address is 203.0.113.7, signs in,
opens the app, gives a script a token and leaves a chat open over a
WebSocket. Mallory, at another IPv4 address, tries one wrong token after
another. Bea comes over IPv6. In front of a second Authwall stands a
proxy that writes Ann in `X-Forwarded-For` as `::ffff:203.0.113.7`.

## Expected

Ann is 203.0.113.7 on her sessions page, at her token's last use, in the
audit log, in the log, in `X-Forwarded-For` to the app, over HTTP and a
WebSocket, and in `bin/log-summary`: as she is where Authwall listens on
0.0.0.0. `AUTHWALL_TRUST_PROXY` finds the proxy by its IPv4 address,
listed alone or in a subnet. Mallory's wrong tokens stop Mallory alone,
and Bea is named by her IPv6 address.

## Why

A socket that listens on `::` gives an IPv4 client as an IPv4-mapped
IPv6 address, `::ffff:203.0.113.7`. The limits and the sessions page read
it as its IPv4; everything else kept it as it came, so one person had two
addresses, and an app that knows an office by its IPv4 one no longer knew
it. The address is read in one place
(`src/helpers/client_ip_from_request.js`), which `req.ip` and a
WebSocket's upgrade both ask.

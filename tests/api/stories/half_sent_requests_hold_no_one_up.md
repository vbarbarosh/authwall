# Half-sent requests hold no one up

Authwall proxies an app with `/favicon.ico` public. An anonymous client opens
256 `POST /favicon.ico` requests, each announcing a large body it never
sends, and keeps them open. Ann, signed in, then opens a page of the app, and
someone else asks for `/favicon.ico`.

## Expected

Ann's page and `/favicon.ico` are answered while the 256 are held. Each
request still takes its own upstream socket for as long as it lasts, as
before; there is no shared cap for them to fill.

## Why

The proxy now keeps its own pool of upstream sockets, with no cap, kept
alive between requests as before. A WebSocket upgrade takes none from it.
No timeout was added for slow responses, which server-sent events and long
polls need; Node's own limit on an unfinished request, five minutes, still
frees what a client never completes.

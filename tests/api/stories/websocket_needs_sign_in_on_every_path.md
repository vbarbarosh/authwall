# A WebSocket needs sign-in on every path

Olga's app serves its scripts under `/lib/`, a public path, and its
landing page under `/landing/`, an optional one, with WebSockets on. A
guest opens the landing page; Ann, signed in, opens the same page, and
her browser opens the page's WebSocket under `/lib/` and `/landing/`.
Her script opens one with her personal access token as well.

## Expected

A guest gets both pages over HTTP, and the app gets no `X-Auth-User`.
The guest's WebSocket is refused `401` on both paths and never reaches
the app.

Ann's page on `/lib/` reaches the app without her `X-Auth-User`, and
her page on `/landing/` with it. Each of her WebSockets opens, with her
session or her token, and the app gets her `X-Auth-User` on both paths.

## Why

Public and optional paths admit guests over HTTP only. A WebSocket is
an open line to the app, kept as long as its credential stands: it is
always opened by a session or a token, on every path, and always tells
the app whose it is. The docs said a public path never gets
`X-Auth-User`; a WebSocket there always did.

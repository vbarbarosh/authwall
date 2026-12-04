# Second Authwall on the host name keeps its own sign-in

Ann uses two apps on one host name, each behind its own Authwall: Reports
on `intranet.test`, Tasks on `intranet.test:8443`. A browser keeps one
cookie per name and host, whatever the port, so both wrote `authwall.sid`:
Ann signed in to Tasks and was signed out of Reports, and back again. Tasks
is started with `AUTHWALL_COOKIE_NAME=authwall.tasks.sid`.

## Expected

- Tasks signs Ann in with `authwall.tasks.sid` and leaves Reports'
  `authwall.sid` as it is; each Authwall knows Ann by its own cookie alone.
- No cookie whose name starts with `authwall.` reaches an app, its own
  Authwall's or the other's, over HTTP or a WebSocket, and an app's
  `Set-Cookie` of one is dropped.
- A name that does not start with `authwall.` stops the start, and so does
  `authwall.erase`, the round count of the doubled cookie's erasers.

## Why

Each Authwall keeps the whole `authwall.` family from its app. A name
outside it would reach the other Authwall's app, which could replay Ann's
session to Tasks; an app could also set it, and sign Ann in as anyone.

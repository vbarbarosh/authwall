# Session cookie sent twice erases the planted copy

Ann is signed in. A script of the app behind Authwall, on Authwall's own
origin, writes Mallory's session into her browser for one path of its
choosing: `document.cookie = "authwall.sid=<Mallory's>; path=/private"`.
Ann opens `/private/notes`.

## Before

Run on `bb27d3e`, in Chromium, Firefox and WebKit: the browser sent both
cookies on `/private`, the planted one first, and Authwall took the
first: the app got Mallory's `X-Auth-User` for Ann's request. The
tester's request with both cookies did the same.

## Expected

A request carrying `authwall.sid` twice is decided by neither copy. On a
page Authwall answers with a `Set-Cookie` deleting the cookie on every
path and domain a copy could have, but its own, and opens the same address
again: the browser now holds Ann's cookie alone, and the app gets Ann. A
form posted, a page more than four parts deep or a WebSocket upgrade is
refused, the copies erased all the same, and `/auth/sidecar` keeps its
401. A request carrying it once goes on as before.

## Why

Signing Ann out (the tester's first idea) would send her to sign-in,
where only her own cookie is sent, and on to her profile: `/private`
would stay out of her reach while the planted copy lives. Erasing it
leaves her where she was, as herself. The request never reaches the
session either: a session made for it would write a cookie over hers.

# A confirmation is spent by the browser that gave it

Ann is signed in. Her browser sends the session cookie with every request of
the host, and to every host of `AUTHWALL_COOKIE_DOMAIN`. A host or a gateway
set up otherwise than Authwall's recipes reads it there, and whoever holds a
copy of it sends requests as Ann.

## Expected

A browser gets a key of its own when it signs in, and with each proof that it
is the owner: the cookie `authwall.sid.browser`, for Authwall's own pages on
that host alone, and not for a script to read. A confirmation counts for a
request that carries the key. A request with the session cookie alone finds
none, and is asked to confirm:

- Ann asks to create a token and confirms it is Ann; "create a token" sent
  first with the session cookie alone makes no token and is asked to
  confirm, and Ann's browser makes hers;
- Ann confirms at one host of the cookie's domain and goes on at another,
  where her browser has the session and not the key: the page there asks
  her to confirm, her proof gives her browser the key, and her token is
  made;
- Hal, held at the confirm page with no address yet, adds his address with a
  sign-in of the last ten minutes for a confirmation: the session cookie
  alone is told "Sign in again before adding an email";
- a cookie of the key's name set from another host spends nothing; sent
  beside Ann's own, it does not lock Ann out;
- a session signed in before the key gets one with its first proof.

## Why

A confirmation covered its action, not who sent it: Ann confirmed creating a
token, and the copy of her session that sent "create a token" first got the
token (AW-139).

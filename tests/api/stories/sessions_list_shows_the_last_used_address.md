# Sessions list shows the last-used address

Ann signs in on her laptop at home, `203.0.113.1`. Mallory copies the
laptop's cookie and uses the session from her own network,
`198.51.100.7`. Ann opens her sessions page to see whether anyone else
is in her account: beside each session it shows an address and when the
session was last used, the last-used address docs/security.md promises.

## Before

Run on `c60fb34`, on SQLite, MySQL 8 and PostgreSQL 17: the laptop's
session showed `203.0.113.1` beside Mallory's time, the same after a use
of a page of the app behind Authwall. The address was written once, at
the sign-in; each use moved only the time. With
`AUTHWALL_TRUST_PROXY=any` the address is the client's own words, and a
sign-in from a 100-character one answered 500 on MySQL and was sent back
to sign-in on PostgreSQL, since `sessions.ip` holds 64 characters.

## Expected

The laptop's session shows `198.51.100.7` once Mallory uses it, through
an `/auth/` page or a page of the app alike, and `203.0.113.1` while
nothing else used it. An address longer than 64 characters signs in, and
the session keeps its first 64, as an auth event does.

## Why

A copied cookie used elsewhere stands out on the sessions page only when
the address there is where the session was last used. The address is
written only when it changes, so a session used from one place costs no
write more than before.

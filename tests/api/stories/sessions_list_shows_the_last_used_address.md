# Sessions list shows the last-used address

Ann signs in on her laptop at home, `203.0.113.1`. Mallory copies the
laptop's cookie and uses the session from her own network,
`198.51.100.7`. Ann opens her sessions page to see whether anyone else
is in her account: beside each session it shows an address and when the
session was last used, the last-used address docs/security.md promises.

## Expected

The laptop's session shows `198.51.100.7` once Mallory uses it, through
an `/auth/` page or a page of the app alike, and `203.0.113.1` while
nothing else used it. The app's live connection, a WebSocket, is a use
too: with no page opened, its opening moves the address, through Authwall
or by a gateway's question at `/auth/sidecar`. An address longer than 64
characters signs in or opens a WebSocket, and the session keeps its first
64, as an auth event does.

## Why

A copied cookie used elsewhere stands out on the sessions page only when
the address there is where the session was last used, whatever used it:
a live connection that moved the time alone showed Ann's own address
beside "just now". The address is written only when it changes, so a
session used from one place costs no write more than before.

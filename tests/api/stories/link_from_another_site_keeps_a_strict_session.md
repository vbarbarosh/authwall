# Link from another site keeps a strict session

Ann's Authwall sets `AUTHWALL_COOKIE_SAMESITE=strict`, with no provider.
Ann is signed in, and opens a link to a page of the app in a web chat, or
the link that confirms her address in her webmail. No browser sends a
strict cookie with a visit another site starts, nor with its redirects.

## Expected

Ann stays signed in. The link from the chat opens the sign-in page, for
Authwall cannot see who asks, and sets no cookie: the next page she opens
herself is the app's. The link in the mail confirms her address in the
browser that signed up, and is not taken for another person's.

## Why

The page that answered such a visit made a new session, and its cookie
took the place of Ann's: the link signed her out, and the confirmation
found nobody signed in and asked as of a stranger. A page makes no
session now: one starts at `/auth/status`, which the page asks itself,
with the cookie
([gateway_check_writes_no_session_row.md](gateway_check_writes_no_session_row.md)).

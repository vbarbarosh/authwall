# A request that fails is answered where it was made

Mallory sends `POST //evil.test/auth/sign-in` to Authwall, with her own
cookie, at a moment its database cannot be reached. Ann's script calls
`POST /api/orders` on the app with her personal access token, and Ann's
browser opens a page of the app, signed in, at the same moment. Ann's
sign-in page posts her password then too.

## Expected

Mallory's request is answered `500` with "An error occurred" and the
request's uid, and sent nowhere: no `Location`, least of all
`//evil.test`. Ann's script and Ann's browser get the same `500`: no
redirect to the sign-in page, no cookie, no sessions row, and Ann's
session holds no error for a page she is not on. Ann's sign-in page is
sent back to itself and shows "An error occurred" with the uid, as
before.

## Why

The error handler read the path of the raw request line, where
`//evil.test/auth/sign-in` reads as the host `evil.test` and the path
`/auth/sign-in`: the sign-in page, so a failed post was sent back to
the line itself, `302 //evil.test/auth/sign-in`, another site. Any
failure outside a page of Authwall was answered like a page's: the error
was written into a session, a new one for a script, and the script was
sent to the sign-in page with a cookie it never asked for. Now only a
page of Authwall, under `/auth`, is sent back to a page, and to one of
Authwall's own; any other request is answered where it was made.

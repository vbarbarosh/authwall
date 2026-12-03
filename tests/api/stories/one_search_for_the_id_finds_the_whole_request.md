# One search for the id finds the whole request

Ben runs Authwall. Ann signs in with GitHub, and GitHub fails: her page
says "An error occurred [req_…]". She sends Ben the id. Ben searches
Authwall's log for it.

## Expected

The search finds every line of Ann's request: where it began, the error
with its stack, and how it was answered.

## Why

The id Ann reads was written on one line of the log only, beside the
log's own group id for the request. Ben searched once for the id, read
that group id, and searched again. Now the request's id is the group:
every line of the request starts with it.

# Flood of strangers stops at the cap

Mallory sends Ann's Authwall request after request with no cookie, from
a hundred addresses: she reads `/auth/status` and posts the sign-in form
with no token, as fast as it answers, and has kept at it for a while.
Each answer is a stranger's session. Ann opens the sign-in page in the
middle of it, types, and signs in.

## Expected

Strangers' sessions stop at 1,000,000: every minute, the ones unused
the longest go. Ann's session, used after them, stays, and she signs in.

## Why

Nothing bounded them. `/auth/status` keeps the token it hands a new
visitor in a session, a post refused for its token keeps its sentence
in one, and the rate limits count a post only after its token is
checked. From one address, rate limiting on or off, 55,000–100,000 rows
a minute were written and kept two days, 34–56 GB, and forever with
`ended_days: 0`. Now the cap and at most a minute of the flood stand,
about 200–280 MB, whatever the retention.

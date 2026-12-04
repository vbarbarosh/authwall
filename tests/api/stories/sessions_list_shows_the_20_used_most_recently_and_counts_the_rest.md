# Sessions list shows the 20 used most recently and counts the rest

Tom's team tests its app in a browser on every push, and each run signs
in as the shared `qa` account in a fresh browser. A month on, `qa` has
2,000 live sessions. Tom opens Active sessions on his laptop to sign the
old ones out.

## Expected

The page lists Tom's laptop as this device, then the 20 other sessions
used most recently, newest first, then "1,980 more sessions, not listed:
Revoke all other sessions signs them out too." The warning about
unfamiliar sessions and Revoke all other sessions sit under it, within
three screens, and Revoke all signs out the unlisted sessions too.
An account with 20 other sessions or fewer sees them all,
with no count line.

## Why

Each account page asked `/auth/status` for every live session, in the
order they were made: 569 KB at 2,000 sessions, fetched again on every
switch between Profile, Sessions and Tokens. The page drew a row for
each, 186 screens of them, the newest sign-in last, and the warning and
Revoke all under all of them. The answer now carries this device, the
20 others used most recently and `sessions_unlisted_count`, how many
more there are; the page says the count.

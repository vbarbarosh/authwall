# Gateway check writes no session row

Ann runs Authwall as a sidecar: nginx asks `/auth/sidecar` before each
request it lets through, a page's images and scripts included. Most of
her visitors are not signed in, and the gateway keeps no cookie from
Authwall's answer to a check.

## Expected

A request that takes no form token writes no sessions row: a gateway's
check, a page's view, a file of the page. A browser's session starts
where its token is handed out, at `/auth/status`, which the pages read
before any form is sent; sign-in goes on as before.

## Why

Every request under `/auth` started a session, and a session started is
a row written. A check carries no cookie for a visitor not signed in, so
each check wrote a row of its own: a page with twenty files, twenty rows.
Rows are pruned, their ids never come back, and once the ids ran out
nobody could sign in (`sign_in_goes_on_past_the_last_session_id`).

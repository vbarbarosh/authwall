# Public page opens signed in while the database is away

Ann's app has a help page for everyone, a public path of Authwall's. She
is signed in when Authwall's database goes away, or stops answering, and
she opens the help page to see what is wrong. A stranger opens it too.
Mallory tries addresses that only look like the help page's.

## Expected

Both read the help page at once, through Authwall or behind a gateway
that asks `/auth/sidecar`. A request for a public path, and the gateway's
question about one, ask the database nothing: not for the session, nor
for a personal access token sent along, right or wrong, which stays with
Authwall all the same. So neither counts as used by it.

A page that needs a sign-in, or one of an optional path, which names a
person signed in, still ends in an error while the database is away.

A path that only looks public (`/help/../notes`, `/help/%2e%2e/notes`,
`//help/notes`, `/HELP/notes`, `/help` for `/help/*`), or that a
gateway's two headers name differently, meets the session as before: a
stranger is asked to sign in, and Ann goes there as herself. Authwall's
own pages keep their session where every path of the app is public.

## Why

The session was read before anyone looked at the path. A stranger's
request carries no cookie, so nothing was read for it and the page
opened. Ann's waited for the database: a minute for one that was gone,
to end in `500 An error occurred`, and for as long as she did for one
that took the question and never answered. Her session decides nothing
on a public path: the app gets the request without `X-Auth-User` either
way.

The path is judged by the same code that later lets the request through,
so the two never disagree about a page.

A sign-in lasts to its deadline however often it is used: someone who
opens only public pages is signed out no sooner, and only their
session's last use stays where it was.

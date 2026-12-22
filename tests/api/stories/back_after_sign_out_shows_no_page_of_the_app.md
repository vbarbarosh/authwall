# Back after sign-out shows no page of the app

Ann reads `/wiki/salaries` on a shared computer, presses Sign out and
leaves. Bea sits down next and presses the browser's Back button, twice.
Another day Ann removes her account there, and Bea does the same.

## Expected

Bea sees the sign-in form both times, never the page Ann read.

The answer to the sign-out, and the one to the removal, tell the browser to
drop its copies of the site's pages: `Clear-Site-Data: "cache"`. An answer
that leaves Ann signed in does not: a sign-out or a removal refused, and a
removal that first asks her to confirm it is her.

## Why

Most apps send no `Cache-Control` with their pages, and a browser shows its
own copy of such a page on Back, asking neither the app nor Authwall. The
session was gone; the page was not.

Browsers heed the header over `https://` and on localhost only, and for the
host that answered: a page read on another host under
`AUTHWALL_COOKIE_DOMAIN` still comes back. An app whose pages must never be
kept sends `Cache-Control: no-store` with them.

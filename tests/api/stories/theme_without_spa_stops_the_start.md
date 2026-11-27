# Theme without spa.html stops the start

Ann makes a theme as docs/themes.md says and mounts her folder over
`design/public_html`, but the wrong one: its logo is there, its
`spa.html` sits one folder down.

## Before

Run on `574c7ce`: Authwall started, `/auth/health` answered 200, and
every page a person opened was plain text, "Empty page" and the route's
name: `/auth/sign-in` showed "Empty page" and "sign_in: GET
/auth/sign-in". Nothing in the log said what was missing.

## Expected

The start stops with a non-zero exit, before it listens, on a line that
names the file: "The page folder has no spa.html:
/app/design/public_html/spa.html (a theme replaces the folder whole:
docs/themes.md)". A theme folder with its `spa.html` starts as before.

## Why

Every screen is that one page, so without it no person can do anything,
and a health check that answers 200 hides it. The page is still read on
every request, so a theme's edit shows at once; a page removed while
Authwall runs leaves the "Empty page" answer as it was.

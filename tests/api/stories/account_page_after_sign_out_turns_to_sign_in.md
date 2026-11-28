# Account page after sign-out turns to sign-in

Ann signs out on a shared computer: she opens her profile, then Sign out,
and presses the button. The page says she is signed out. Bea sits down
next and presses the browser's Back button, as people do, twice.

## Before

Run on `c60fb34`, in Chromium, Firefox and WebKit, 3 runs of 3 each.
The first Back showed "Sign out? You're signed in as foo. This will end
your current session." at `/auth/sign-out`, to nobody signed in. The
second showed the profile at `/auth/profile`: "(no name)", "Loading…" for
good under Connected identities, and a Set a password form. A visit to
the same address turned to sign-in: the server sends a signed-out visit
there, but Back takes the page from the browser's history and its cache,
and the page itself stayed on the view of its address. The same after a
sign-out in another tab: in this one, "View sessions →" opened the
sessions view with nobody signed in.

## Expected

Each of these turns to sign-in, as a visit does, at
`/auth/sign-in?return=` and the address it was on. Ann signing in there
again lands on her profile. The demo bar, for styling a theme, still shows
every screen with nobody signed in, Back to it too.

## Why

An account page with nobody signed in can only stay empty, and says
nothing of why. The page now asks the same question the server asks of a
visit, whatever way it was reached: is anyone signed in?

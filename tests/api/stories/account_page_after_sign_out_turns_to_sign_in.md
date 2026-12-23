# Account page after sign-out turns to sign-in

Ann signs out on a shared computer: she opens her profile, then Sign out,
and presses the button. The page says she is signed out. Bea sits down
next and presses the browser's Back button, as people do, twice.

## Expected

Each of these turns to sign-in, as a visit does, at
`/auth/sign-in?return=` and the address it was on. Ann signing in there
again lands on her profile. The sign-out page is not among them: sign-in
took its place. The demo bar, for styling a theme, still shows every screen
with nobody signed in, Back to it too.

## Why

An account page with nobody signed in can only stay empty, and says
nothing of why. The page now asks the same question the server asks of a
visit, whatever way it was reached: is anyone signed in?

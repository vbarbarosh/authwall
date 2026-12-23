# A connect starts from the profile alone

Ann is signed in to Authwall. A page on another site, or a mail, has a link
to `https://auth.corp.test/auth/google?connect=1` under words of its own, and
she opens it.

## Expected

It opens her profile, which says "Nothing was connected: press Connect beside
the account you want". Google is not asked, and nobody is mailed. What waited
in her session still waits: her confirmation of another action, a sign-in on
its way at GitHub. With nobody signed in the link leads to the sign-in page.

Connect beside Google on her profile is a button. It posts with the page's
CSRF token, and the answer sends her browser to Google. A form on another
site has no such token and is refused.

Two connects still go on by that address, for her session holds them already:
the one she has just confirmed, for its own provider and once, and the one
whose ask about an account that would be removed she answers with "Connect
anyway", by the uid of that ask.

## Why

Any link started a connect (AW-68). Ann, signed in to Google too, came back
from it with that Google account connected where it had her primary address.
Where it had another, the link mailed her a code she had not asked for, and
its connect took the place of the confirmation she had open. What signs her
in is hers to choose, and a link had chosen.

What the browser does is tried by
`tests/playwright/connect-starts-from-the-profile-alone.spec.js`.

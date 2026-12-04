# Sign-in link opened signed in goes to its return

Nina signed in to the team's notes this morning. A page of the app left
open from yesterday still shows its "Sign in" link, which names the page
to come back to, `/auth/sign-in?return=/app/notes`; she presses it.

## Expected

Nina lands on her notes, as after a sign-in. A sign-up link that names a
return does the same. With no return, or one the check refuses (another
site), she lands on her profile.

## Why

The sign-in and sign-up pages send anyone signed in to the profile, and
that step dropped the return: Nina landed on Authwall's profile instead of
her notes. It now follows the return through the same check every step
after a sign-in uses.

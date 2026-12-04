# Sign-out link comes back to its page

Paula reads the team's front page, `/landing`, open to guests and
signed-in people alike. Its "Sign out" link names the page to come back
to, `/auth/sign-out?return=/landing`; she presses it and confirms Sign out.

## Expected

Paula is back on the front page, signed out, as a sign-in or a sign-up
from it comes back to it. With no return, or one the check refuses
(another site), she lands on the sign-in form. A return to a page that
needs a sign-in ends on the sign-in form, which comes back to that page.

## Why

The server's sign-out already followed a return, through the same check
as a sign-in's. The Sign out button posted without it: Paula was signed
out and left on the sign-in form, a page she had not asked for. It now
posts the return its page was opened with.

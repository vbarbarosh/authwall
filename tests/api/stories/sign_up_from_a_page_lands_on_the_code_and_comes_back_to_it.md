# Sign-up from a page lands on the code and comes back to it

Nina opens the team's report, `/reports/q4`, and is sent to sign in.
Nina has no account yet and creates one there, with her address.
The address must be confirmed before the app lets Nina in.
Authwall mails her a code.

## Expected

Nina lands on "Check your email", with the boxes for the code.
Nina types the code and is back on `/reports/q4`.
A sign-up through Facebook from that page lands on the code the same.
Back another day, still unconfirmed, Nina is held at "Verify your email":
Send verification email takes her to the code,
and the code to the report.
So does an address added there, by an account with none.
A return to another site is dropped, as at sign-in:
the code then ends on "Email verified!".

## Why

The sign-up's answer put the page before the notice.
Nina was sent back to `/reports/q4` and held there at once.
"Verify your email" offered only Send verification email,
which answered "Verification email already sent. Please wait."
The code just mailed had nowhere to go.
A sign-up through Facebook did the same.
Sending from the held page dropped the page,
and the code ended on "Email verified!" instead of on the report.
The notice now comes first and carries the page as its own return;
Send, an address added there and the code all keep it.

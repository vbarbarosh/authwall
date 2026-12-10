# A provider that is off offers no route

Ann ran Authwall with Google and GitHub, then turned Google off. Ben's
account has a password, Google and GitHub. Cy signed up with Google and
has no password.

## Expected

Ben's profile keeps the Google row, Linked, with no Disconnect; the
GitHub row keeps its Disconnect. When Cy is asked to confirm it is the
owner, the confirm view offers no "Sign in again with Google"; with no
other way, it says the account has nothing to confirm with here.

## Why

A provider that is off has no routes: `create_app.js` mounts
`/auth/<provider>` and its disconnect only while it is on. The page drew
Disconnect and "Sign in again with" from the account's linked identities
alone, so Ben's Disconnect and Cy's sign-in again were answered 404 Not
Found. The page now draws them only for a provider `/auth/status` lists
in `flows`. The note that there is nothing to confirm with follows the
ways the view offers: it stayed hidden for an account with a primary
address and no mailer, and the view stood empty.

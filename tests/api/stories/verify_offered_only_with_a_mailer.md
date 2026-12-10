# Verify offered only with a mailer

Ann runs Authwall with Facebook alone and no mailer. Ben signs up with
Facebook, which vouches for no address: Ben's profile shows the address
it gave as Unverified.

## Expected

The address row shows Unverified and no "Verify →": no verification
can be asked there. Where a mailer is on, the button shows and opens
"Verify your email", as before.

## Why

A verification is mailed, and without a mailer its route,
`POST /auth/email-verify/request`, is not mounted. The button showed on
every install, so Ben opened "Verify your email", pressed Send, and the
request was answered 404 Not Found. The page now draws the button
only when `/auth/status` says the mailer is on, in
`actions.can_change_email`, as it does for "Forgot password?".

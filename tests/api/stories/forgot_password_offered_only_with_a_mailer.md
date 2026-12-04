# Forgot password offered only with a mailer

Ann runs Authwall with no mailer, as the zero-config default does. Ben,
on its sign-in page, has forgotten his password.

## Expected

The sign-in form shows no "Forgot password?": no reset can be asked
there. Where a mailer is on, the link shows and opens "Reset your
password", as before.

## Why

A reset is mailed, and the server refuses every reset without a mailer:
"Password reset is disabled". The link showed on every install, so Ben
opened the reset form, typed his address, and only then read that no
reset can be asked. The page now draws the link only when
`/auth/status` says the mailer is on, in `actions.can_change_email`, as
the profile already does for adding an address.

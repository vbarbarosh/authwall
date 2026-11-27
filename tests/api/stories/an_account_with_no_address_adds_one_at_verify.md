# An account with no address adds one at verify

Authwall runs with a mailer and its default flows, username and email,
so a confirmed address is required. Sam signs up with a username and a
password, no address.

## Before

Run on `0337f0e`, in a browser: Sam landed on "Verify your email", and
every page of the app sent him back there. Its one button, "Send
verification email", answered "No unverified email found". The page had
no field for an address, and nothing on it could get him through. The
add-address route already took an address from an account held there
right after its sign-in; the page never offered it.

## Expected

The page sees that the account has no address and asks for one: "Add
your email", a field, and "Add and send the link". The address is added
and its link mailed, as the profile's "Add email" does; the link
confirms it and the app lets Sam in. The verify request for such an
account names adding an address. An account with an address to confirm
sees the page as before. An account that is not held, reaching the page,
confirms it is the owner first, as on the profile.

## Why

An address is what the confirmation step needs, and an account with
none has nowhere to be sent a link; the step must ask for one where it
holds the account. It is the default setup's case, not a rare one: with
a mailer, username sign-up and email sign-up are both on, and
confirmation then resolves to required.

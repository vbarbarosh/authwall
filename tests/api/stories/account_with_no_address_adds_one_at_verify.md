# Account with no address adds one at verify

Authwall runs with a mailer and its default flows, username and email,
so a confirmed address is required. Sam signs up with a username and a
password, no address.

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

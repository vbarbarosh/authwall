# An old sign-in signs in again at verify

Authwall runs with a mailer and its default flows, username and email,
so a confirmed address is required. Sam signs up with a username and a
password, no address, and is held at "Verify your email", which asks
him for one. He leaves for lunch and comes back twenty minutes later.

## Before

Run on `1877482`, in a browser: Sam typed his address and pressed "Add
and send the link". The page answered "Sign in again before adding an
email", and its only button was "Add and send the link", which answered
the same. The profile's "Add email" answered the same, with no button
either. Nothing on either page signed him in again: "Back to profile",
then "Sign out", then signing in was the only way, and he had to find
the page again.

## Expected

Under that answer stands a "Sign in again" button. It signs Sam out and
opens sign-in, which comes back to the page he pressed it on, the
verify page with the app's page it was holding him from, or the
profile. Signed in afresh, he adds his address, its link is mailed and
confirms it, and the app lets him in. Another answer shows no such
button, and the next add takes it away. A sign-out that does not go
through leaves him signed in, and the page says so.

## Why

The ten minutes stay: an old session alone must not add an address,
for a borrowed browser would then give the account a way back to
someone else (AW-119). Only a fresh sign-in stands for "confirm it is
you" while the account is held, and the page that asks for it must
give a way to do it.

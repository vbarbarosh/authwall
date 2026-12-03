# Code typed after the link shows the address verified

Nina signs up with an email and a password. Her mail holds both a link
and a code. She opens the link in a new tab, which verifies the address,
goes back to the first tab, still on "Check your email", and types the
code.

## Expected

She lands on "Email verified!", where a right code takes her, with no
error. An account with no address at all is still told to add one.

## Why

The address was verified meanwhile; the code has nothing left to do.
"Request another email" already sends such a session on; the code was
answered "No unverified email found", which told her nothing she could
act on.

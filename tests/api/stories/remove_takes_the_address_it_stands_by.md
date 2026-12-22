# Remove takes the address it stands by

Ann's account has two addresses: `ann@corp.test`, her primary one, and
`ann@gmail.test`, which her Google account brought along. The profile shows
each in its own row, with a Remove button. She presses Remove beside
`ann@gmail.test`.

## Expected

The page names the address: "Removing ann@gmail.test needs the owner:
confirm it is you, then remove it again". She does, and `ann@gmail.test` is
gone and is told of it. `ann@corp.test` stays, and stays primary.

A confirmation given for one address removes no other. An address already
removed in another tab removes none in its place. Where a confirmed address
is required to sign in, she may remove one of the two, and not the last. A
profile page left open since before its buttons named their address still
removes the only address of an account; where there are two it is told to
reload, and both stay.

## Why

Both buttons sent the same request, and it removed the account's oldest
address. Ann's primary went in place of the one she pressed, her Gmail
became the primary, and her codes and reset links went there. The page she
confirmed on said "your email address", not which. Where a confirmed address
is required, neither could go: "a verified email is required to sign in",
though the other one was verified.

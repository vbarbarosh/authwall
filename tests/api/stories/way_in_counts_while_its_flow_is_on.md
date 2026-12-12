# A way in counts only while its flow is on

Bea signs up with Google where Google is the only flow
(`AUTHWALL_FLOWS=google`). Google vouches for `bea@authwall.test`, so her
account holds two identities: Google and the address. Later she disconnects
Google.

## Expected

The disconnect is refused: "Cannot disconnect Google: it is your only
sign-in method", and Google stays linked. Her address signs nobody in here:
there is no password flow and no magic link. With magic links on, the address
is a way in and the disconnect goes through.

The same rule holds for whatever remains:

- Gil has a username, a password and Google. With the password flow off the
  disconnect is refused; with it on, it goes through.
- Vera has her address, a password and GitHub. With GitHub off, removing the
  address is refused: "Cannot remove email: it is your only sign-in method".
  With GitHub on, the address goes.

## Why

The disconnect and the address removal counted the identities that remain,
whatever flows are on. An identity whose flow is off let the removal through,
and the owner was left with an account nothing could sign in to: the
sign-in, the reset and the magic link answered 404, and a return with Google
was refused, "An account already uses this address" (M-02).

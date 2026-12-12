# A claim that is refused takes no address

Ann signs up with `ann@corp.test` and a password, and does not confirm the
address. Once the confirmation window has passed (15 minutes by default) the
address yields to the next account that claims it
([pending_address_yields_to_its_owner.md](pending_address_yields_to_its_owner.md)).

## Expected

The address leaves Ann's account in the step that gives it to the other
account, and in no step before it:

- Mallory signs up with `ann@corp.test` and a username somebody has: the
  sign-up is refused, "Username already exists", the address stays Ann's and
  Ann signs in with it as before;
- Bea, signed in, adds `ann@corp.test` and is asked to confirm it is Bea: the
  address stays Ann's while the confirmation waits, and moves once Bea has
  confirmed and adds it again;
- Bea asks to change Bea's address to `ann@corp.test`: the request and its
  approval move nothing, and the link mailed to the address moves it.

## Why

The address was taken off Ann's account before the claim was judged. A claim
refused a line later had already taken it: the address belonged to nobody,
and Ann, with no other way in, could not sign in again (AW-125).

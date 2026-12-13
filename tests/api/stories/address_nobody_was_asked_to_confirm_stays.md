# An address nobody was asked to confirm stays with its account

Where a confirmed email is not required (`AUTHWALL_CONFIRM_EMAIL_REQUIRED=no`,
or no confirmation is sent at all), Ann signs up with `ann@corp.test` and a
password and is in at once. Nobody asks Ann to confirm the address, so it
stays unconfirmed for as long as Ann uses the account.

## Expected

The address stays Ann's, however long ago Ann signed up:

- Mallory signs up with `ann@corp.test` sixteen minutes later: "Email already
  exists", and Ann signs in with the address as before;
- Bea, signed in, adds `ann@corp.test`, or asks to change Bea's address to
  it: "Email already registered", and no link is mailed to the address.

Who proves the mailbox still gets the address
([pending_address_yields_to_its_owner.md](pending_address_yields_to_its_owner.md)).
Sid typed Vera's address at sign-up: Vera's magic link, or a provider that
vouches for the address, moves it to Vera, once she says the account is not
hers
([mailbox_proof_asks_before_it_removes_an_account.md](mailbox_proof_asks_before_it_removes_an_account.md)).
An email change does not: its
link gives the address to the account that asked for the change, not to
whoever opened it, so one click by Ann on a change Mallory asked for would
take Ann's address.

Where a confirmed email is required, nothing changes: an address nobody
confirmed within the confirmation window goes to the next sign-up.

## Why

The confirmation window (15 minutes by default) tells an abandoned sign-up
from a live one only where somebody is asked to confirm. Where nobody is,
every address was past the window fifteen minutes after its sign-up, and the
next sign-up with it took it: Ann could not sign in again (AW-125).

# A moved address leaves no account nobody can enter

Ann signs up with `ann@corp.test` and a password, with no username, and never
confirms the address. Where a confirmed email is required, the address goes
to the next sign-up once the confirmation window has passed
([pending_address_yields_to_its_owner.md](pending_address_yields_to_its_owner.md)).

## Expected

Mallory signs up with `ann@corp.test` after the window. The address moves to
Mallory's account, and Ann's account, left with no username, no provider and
no address, is removed in the same step: its sessions and tokens go with it,
and the browser Ann left on the confirm page is signed out. The auth log
keeps an `account_removed` event with the account's uid, its slug and the
reason `no_identity_left`.

Gil signed up with a username too. Gil's account stays when its address
moves, and Gil signs in with the username.

Where nobody is asked to confirm, an address moves only to a proof of the
mailbox
([address_nobody_was_asked_to_confirm_stays.md](address_nobody_was_asked_to_confirm_stays.md)).
Sid typed Vera's address at sign-up: Vera's magic link asks whose the
account is
([mailbox_proof_asks_before_it_removes_an_account.md](mailbox_proof_asks_before_it_removes_an_account.md)),
and on her "Start a new account" takes the address; Sid's account, with
nothing else to sign in with, is removed the same way, the picture Sid
uploaded with it.

## Why

The account stayed as a row nobody could sign in to: no name to sign in
with, no address to reset its password by. The browser Ann had left open
stayed signed in to it (AW-125).

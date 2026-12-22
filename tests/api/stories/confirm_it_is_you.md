# Confirm it is you

Some actions must come from the owner, not from whoever holds a signed-in
session for a moment: linking a provider account that does not use the
primary address (`provider_link_from_a_borrowed_session_needs_the_owner.md`), and later the other
sensitive changes of AW-04. Before such an action, Mocha confirms it is them.

Mocha has a password and the primary address `mocha@authwall.test`.

1. Mocha asks for a code. Authwall mails a 6-digit code to the primary
   address, valid for 10 minutes. Mocha types it in.
2. Or Mocha types the account's password instead, but not to link a provider
   account (`password_alone_connects_no_account.md`).
3. Or, for an account with no password, a sign-in again with a provider
   account already linked to it ("Sign in again with Google"). An account
   with a password confirms with it instead: a provider still signed in in
   the browser asks nothing (AW-123,
   `borrowed_browser_cannot_confirm_with_google.md`).

## Expected

Either way the session is marked confirmed (`confirmed_at`), for the action
that asked (`confirmed_for`). The mark lives in this session only: a new
sign-in starts without it, and the action spends it
(confirmation_is_spent_once.md).

- A wrong code or password is refused, and so is the sixth attempt within 15
  minutes, even with the right answer. Wrong codes and wrong passwords count
  together, and the count survives a restart.
- A code allows 5 guesses; after them even the right code is refused.
- An account with no primary address cannot ask for a code; it confirms with
  its password. An account with no password confirms with a code.
- A provider account that is not linked to this account is refused, and the
  refusal counts as a failure. After a provider confirms, the owner goes on to
  the action that asked for it.

## Why

A borrowed session can do anything the owner can do in the profile. The code
proves control of the primary mailbox, the password proves knowledge of the
secret, and a provider sign-in proves control of the linked account, which is
all an account with no password has; the borrower has none of them. Counting failures in the database, per
account, keeps the budget across codes, across processes and across restarts,
unlike the in-memory throttles.

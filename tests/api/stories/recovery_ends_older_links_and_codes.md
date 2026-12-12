# A recovery ends the links and codes mailed before it

Ann's password leaked. Someone who read her mailbox for a moment, or borrowed
her session, left things in flight: a magic link to her address, a code that
confirms it is the owner. Ann resets her password, and removes the address
whose mailbox was read.

## Expected

- The magic link mailed before the reset no longer signs in: "Invalid or
  expired magic link".
- The code mailed to the address she removed no longer confirms in the
  browser that had asked for it: "Invalid or expired code", and no token is
  made.

Two more links end where they should:

- Ann signs up, asks for the confirmation mail again and types the second
  mail's code. The first mail's link, opened in a browser that is not signed
  in to her account, asks to sign in first and hands nothing over: her
  password and her session stay.
- Ann clicks the link of an email change, and a recovery ends that link
  between the click and the change: the answer is "Invalid or expired email
  change link", and her address stays as it was.

## Why

The cleanup a recovery runs named reset, email-change and verification rows
and left magic links and confirm codes out: the old magic link signed in after
the reset, and a code mailed to an address removed since still confirmed for
the browser that had asked (AW-86). A confirmation link handed over an account whose only way
in was its password without looking whether the address had been confirmed
since: the first mail's link took the account from Ann after she had confirmed
it (AW-135). The email change marked its link used whatever its state, so a
link ended a moment before still changed the address (AW-71).

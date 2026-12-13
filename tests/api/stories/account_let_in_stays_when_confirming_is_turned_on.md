# An account let in stays when confirming is turned on

Where a confirmed email is not required, Ann signs up with `ann@corp.test`
and a password and is in at once. She uses the app for weeks. Then a
confirmed email becomes required: the operator sets
`AUTHWALL_CONFIRM_EMAIL_REQUIRED=yes`, or sets up a mailer where there was
none, which turns it on by itself.

## Expected

Ann's account stays hers:

- Mallory signs up with `ann@corp.test`: "Email already exists", before
  Ann's next sign-in and after it;
- Bea, signed in, adds `ann@corp.test`, or asks to change Bea's address to
  it: "Email already registered", and no link is mailed to the address;
- Ann signs in with her password and is held at the confirmation. She asks
  for the mail there, opens its link, and is in, the address confirmed.

Who proves the mailbox is asked first, as anywhere
([mailbox_proof_asks_before_it_removes_an_account.md](mailbox_proof_asks_before_it_removes_an_account.md)).

A sign-up nobody finished is another thing. Where a confirmed email is
required from the start, Sid signs up with `ann@corp.test` and never gets
past the confirmation. Weeks later Ann's own sign-up with the address
removes that account and starts hers, as before
([address_nobody_was_asked_to_confirm_stays.md](address_nobody_was_asked_to_confirm_stays.md)).

At the upgrade an account with a session that reaches the app is marked as
let in; an account held at the confirmation, or with no session, is not, and
gets its mark at the next sign-in that lets it in.

## Why

Where a confirmed email is required, an address nobody confirmed within the
confirmation window goes to the next sign-up, and an account with nothing
else to sign in with goes with it. That tells a sign-up nobody finished from
a live account only while the requirement stood from the account's first
minute. Authwall looked at the requirement as it is now: once it was turned
on, every account made before it was past its window, and one sign-up form,
with no mailbox and no password of Ann's, removed her account and its user
id. Authwall now keeps the time an account was first let in with nothing
left to confirm (`users.entered_at`), and no sign-up, add or email change
removes an account that has it.

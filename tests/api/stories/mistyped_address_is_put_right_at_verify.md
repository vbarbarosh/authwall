# Mistyped address is put right at verify

Authwall runs with a mailer, so a confirmed address is required. Dana
signs up by email and a password, and types `dana@exmaple.test` for
`dana@example.test`. She is held at "Check your email", and no mail
comes: it went to a mailbox of someone else's, or nobody's.

## Expected

The page names the address the letter went to, so she sees the typo, and
offers "Wrong address? Change it"; so does "Verify your email", and
Change on her profile. All three open one form, holding the address she
has. She corrects it and presses "Send the link there": the right address
takes the wrong one's place, its letter comes, and its link or code lets
her into the app, to the page she asked for. From then on she signs in
with the right address and the same password.

The letter at the wrong address does nothing any more, neither its link
nor its code, nor a sign-in link mailed there, nor one that was on its way
at that very moment; a password reset asked for that address mails nobody.

The rules of adding an address hold, and an address refused by them
changes nothing, the old one and its letter stay:

- a sign-in of the last ten minutes, or "Sign in again before adding an
  email", whose button comes back to the form
- an address mailed less than a minute ago waits
- an address another account confirmed is "Email already registered"
- an address the access rules refuse is refused by them

The address she has, sent again, is mailed another letter, as "request
another email" does: its minute waited, however old the sign-in.

An account that is not held, and one with a confirmed address, changes its
address as before. The audit log gets the address that went and the one
that came.

## Why

The address was her only way in, so it could not be removed; a second one
could not be added beside it, and a change is approved at the confirmed
address she had none of. All she could do was sign up once more.

The right address comes in place of the wrong one, never beside it: the
wrong mailbox is a stranger's. Left on the account, it could still open
its letter, confirm itself there, and have a password reset mailed to it.

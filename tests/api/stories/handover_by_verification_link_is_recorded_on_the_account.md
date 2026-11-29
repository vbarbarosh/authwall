# Handover by verification link is recorded on the account

Mallory signed up with Ann's address and a password of her own, and
never confirmed it. Ann finds the verification mail in her mailbox and
opens its link in her own browser, where nobody is signed in: confirming
makes the account hers, ends Mallory's password and sessions, and has
her set a new password. Later Ann reads the account's sign-in history.

## Expected

The handover is recorded against the account handed over, `new_owner`
in it; a verification in the same browser is recorded as before.

## Why

The moment an account changes hands is the one its new owner most needs
to find in its history. The other links that work without a session, an
email change's approval and a password reset, name their account too.

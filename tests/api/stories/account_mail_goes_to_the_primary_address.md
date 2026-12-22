# Account mail goes to the primary address

Ann signed up with `ann@old.test`, her primary address, and connected her
Google account, which brought `ann@gmail.test` along. She moves to a new
mailbox and changes the account's email to `ann@new.test`: the old address
approves, the new one confirms, and her profile shows it as the primary.

1. She signs out and in again.
2. She changes her password.

## Expected

Both notices, "New sign-in to your account" and "Your password was
changed", go to `ann@new.test`, the address the profile calls primary, and
so does every other mail to the account. Her profile's heading and the
operator's `bin/activity-summary` name her by it too.

An account with no primary address is written to and named as before: by
its confirmed address, or, where a mail may go to a pending one, by that.

## Why

A changed address is a new row, and the mail went to the account's oldest
confirmed one. From the day Ann changed her address, every notice of a
sign-in or a new password went to her Gmail, which she may read once a
month, and none to the address she had just chosen.

# Password alone connects no account

Ann's account has a password and the primary address `ann@authwall.test`.
Mallory found the password out.

1. Mallory signs in with it, clicks "Connect GitHub" on the profile and
   signs in to GitHub as `mallory@evil.test`.
2. Authwall asks her to confirm that she is the owner. She gives Ann's
   password again.
3. Ann hears of it and resets her password by mail.
4. Mallory comes back the next day and chooses "Continue with GitHub".

## Expected

Step 2 connects nothing: *"Your password is not enough to connect an
account: confirm with the code sent to your primary address"*. A wrong
password gets the same answer. The code is in Ann's mailbox. At step 4
Mallory's GitHub opens no account of Ann's.

Ann connects her own GitHub, of her address at home, with the mailed code,
and it still signs her in after a reset.

Where no code can come the password confirms, as before: with no mailer, or
an account with no primary address. So Ann, who lost that mailbox, removes
the address with her password first, then connects with it; the address
removed hears of it by mail.

## Why

A password proves who knows it, and the one who found it out knows it too. A
reset ends the password with every session and token made under it, but the
account it let in stayed, a sign-in of its own, and the mail about it told
Ann to reset her password, the one step that did not help.

The reset does not disconnect accounts instead. It would take the ones Ann
connected herself, at every forgotten password, and a reset that Mallory asks
for through an address of her own would take Ann's.

# Stranger who signs up with your address never gets in

Authwall admits `corp.test` and requires a confirmed address.
`victim@corp.test` belongs to Vera. A stranger, who is not at corp.test,
signs up with `victim@corp.test` and a password of their own. Authwall holds
the stranger at "confirm your email" and mails Vera a "Welcome, confirm your
email" link.

Vera did not sign up, but the mail looks like any other. She clicks the
link, on her phone.

## Expected

Vera's tap never lets the stranger in. Opened outside the browser that
signed up, the link opens a page that says the account will change hands
(AW-79); its button verifies the address and hands the account to whoever
reads the mailbox: every session of the account ends, the stranger's
password stops working, and Vera's phone goes to "set a new password". The
account is hers.

## Why

A verification link proves that whoever clicks it reads that mailbox. It
proves nothing about who signed up. Today the click hands its proof to the
browser that signed up (AW-25).

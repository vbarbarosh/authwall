# Mail with nowhere to go is no error

Ben runs Authwall with a mail service on. Ann signs up with a username
and a password, no address; later she changes her password. Bea signs
up with GitHub, which gives Authwall no address of hers. Cid, whose only
address is not confirmed, signs in.

## Expected

Each is done as asked: Ann and Bea are signed up, Ann's password is
changed, Cid is signed in. No mail leaves: the welcome and the two
notices have no address to go to, none at all or none that is
confirmed. Nothing is reported as an error: the error handler writes no
line.

## Why

A mail that follows an action goes to the account's address, and a
notice of a new sign-in or of a changed password only to a confirmed
one. For an account with no such address the mailer raised
`User user_id=… has no associated email`, reported through the error
handler each time: a log line and a Sentry event for an action that
went right. `send_email_nothrow`, which sends every such mail, now looks
for the address first and sends only when there is one.

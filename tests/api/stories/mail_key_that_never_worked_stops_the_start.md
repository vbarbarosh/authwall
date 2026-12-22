# Mail key that never worked stops the start

Olga sets Authwall up with its mails sent by Resend, and copies the key
without its last letters.

## Expected

The start stops, and its error says: "No mail leaves: Resend refuses the
key in AUTHWALL_RESEND_KEY: API key is invalid". The key itself is not in
it. She copies the key whole, and Authwall starts.

Months later she clears old keys at Resend, and deletes Authwall's with
them. That night the server restarts. Authwall starts, for the key worked
once, and Ann signs in with her password. The log and Sentry say the same
sentence at once, and again every day.

A key that works is a line in the log, `[mail_key_accepted]`. So is one
made to send mails alone, which Resend refuses the question by a name of
its own. The question sends no mail. The database keeps a hash of each key
that worked, never the key.

A mail service that does not answer in five seconds is a line in the log
too, `[mail_key_unanswered]`, and no error: it says nothing of the key. The
start goes on, and the next one asks again before it listens.

## Why

Authwall started with either key and said nothing. The first mail that did
not leave told it, days later: Bea's sign-in code never came, and she had
no other way in.

A key that never worked is a wrong setting, best told to Olga while she
looks at it. One deleted since is not: a start that stops would close the
app to everyone at the next restart, to those who sign in with no mail too.

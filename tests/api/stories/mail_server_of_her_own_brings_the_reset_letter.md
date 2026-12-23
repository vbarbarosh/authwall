# Mail server of her own brings the reset letter

Olga's company has a mail server, `mail.myapp.test`, with a certificate of
the company's own authority, and no account at a mail service. She gives
Authwall a mailbox there:

```sh
AUTHWALL_SMTP_URL='smtp://notes%40myapp.test:pass%23word@mail.myapp.test'
AUTHWALL_SMTP_FROM='Notes <noreply@myapp.test>'
NODE_EXTRA_CA_CERTS=/etc/ssl/company-ca.pem
```

## Expected

Authwall starts, and `[mail_key_accepted]` in the log says the server let it
in; no letter was sent for that. Bob forgot his password and asks for a
reset: the letter reaches him through Olga's server, from Notes, and its
link sets a new password, which signs him in.

A wrong password stops the start: "No mail leaves: the mail server refuses
the user and the password in AUTHWALL_SMTP_URL: 535 5.7.8 Authentication
credentials invalid". So does a server that offers no STARTTLS, before the
password or a letter goes to it, and so does a certificate Node.js does not
trust, as the company's is without `NODE_EXTRA_CA_CERTS`.

A server that is down says nothing of the setup: the start goes on with
`[mail_key_unanswered]` in the log, and once the server is back the letters
leave.

A server that turns away in the middle of the day is an error in the log and
in Sentry, with what the server said. Neither they nor the database hold the
password or the mailbox's name, even when the server repeats both.

## Why

Without an account at Resend, Mailjet or Amazon SES no mail left: Bob could
set no new password by himself, and the address of a new account was never
confirmed.

A password in an address is easily taken along: an error of the mail
library holds what the server said, and a server may say what it was sent.

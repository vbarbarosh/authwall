# Mail from before a mode switch is answered in words

Authwall signs in by a mailed link (`AUTHWALL_MAGIC_LINK=link`). Ann asks
for one. Before she opens it, the operator restarts Authwall with
`AUTHWALL_MAGIC_LINK=code`, or with nothing set, which mails both. Ann's
page now asks for a code, and she types one: an old one from her mailbox,
or a guess.

The same happens to Ben, who was mailed a link to confirm his address
(`AUTHWALL_CONFIRM_EMAIL`), and the other way round to someone mailed a
code before links took over.

## Expected

Ann's request holds no code, so no code matches it: she reads "Invalid or
expired code", as for any wrong one. It counts as a wrong code of her IP
address, and not as one of the ten her own address gets per hour: no code
was sent there to be guessed.

She asks again. Within a minute of the link's mail nothing new is sent,
and the page says so: "Asking again within a minute sends nothing new."
After it she is mailed a code, and it signs her in.

Ben reads "Invalid or expired verification code", asked again too soon
"Verification email already sent, please wait", and a minute later the
new mail's code confirms his address.

A code mailed before a switch to `link` reads "Sign-in by code is
disabled", or "Email verification code is disabled"; asked again after
the minute, the link signs in, or confirms.

## Why

A request made in link mode stores no code, and the code typed for it was
compared with nothing: the comparison failed, and Ann read "An error
occurred" with a request number. It told her neither that the code was
wrong nor that she could ask again, the log took it for a fault of
Authwall, and it was not counted as a wrong code.

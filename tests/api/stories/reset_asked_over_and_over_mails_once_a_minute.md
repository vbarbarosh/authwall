# A reset asked over and over mails once a minute

Ann's address `ann@authwall.test` is verified. Mallory knows it and asks for
a password reset for it six times in a minute, each from a fresh browser.
Ann, who forgot her password, asks for one too, a moment later, typing
`ANN@authwall.test`.

## Expected

Ann gets one mail. Every ask is answered the same way, with the notice an
address nobody holds gets. The link of that one mail sets Ann's password.

A minute after the mail, an ask mails a new link, and the first one still
works until it is used or expires. A mail that failed holds no wait: asked
again at once, it is sent; the failure is in the log, and the ask read the
notice, as every ask does. The minute is the address's own: an ask for
another address is mailed at once.

## Why

Each ask mailed a new reset link, so anyone who knew an address could fill
its mailbox, as fast as the per-IP limit let them and faster from many IP
addresses (AW-137). The sign-up mail and the magic link already waited a
minute per address. The wait is read from the reset mails sent, so it holds
across browsers and IP addresses, and after a recovery deletes the links.

A new link does not end the one before: a stranger asking each minute
would then end the link Ann is about to open.

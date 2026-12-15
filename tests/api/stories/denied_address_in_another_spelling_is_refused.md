# Denied address in another spelling is refused

The operator denies `bad@gmail.com`, Bob, who left, and the domain
`evil.test`. Gmail delivers `bad@googlemail.com` to Bob's mailbox too, and
a domain written with a final dot, `gmail.com.` or `evil.test.`, is the
same domain to the mail system. GitHub sign-in is on.

## Expected

Every other spelling of a denied mailbox or domain is refused as the
denied one is: Bob's sign-up as `bad@googlemail.com` or `b.a.d@gmail.com.`,
GitHub giving `b.a.d+gh@googlemail.com`, and Bob's account from before the
rule holding `bad@googlemail.com` answer "Email is not allowed"; a magic
link to `eve@evil.test.` answers "Email domain is not allowed", nothing
mailed. With `gmail.com` denied, `googlemail.com` is refused, and the
other way round.

`sam@googlemail.com`, not denied, signs up as before and is stored at
`googlemail.com`, as he typed it. The allow lists stay exact: with `ann@gmail.com` allowed,
`ann@googlemail.com` and `ann@gmail.com.` are refused, as before.

## Why

A denied address names a mailbox, and the mailbox has other addresses:
the deny check reads `googlemail.com` as `gmail.com`, drops a final dot
from the domain, writes the domain in its ASCII form, and at Gmail drops
the dots and the `+tag` of the name, for the address and for the denied
entries alike. It is one check, `authorize_email`, which every way in and
the check of the addresses an account holds go through. What is stored
is not changed, and allow lists are not widened: another spelling admits
no one an allow list does not name.

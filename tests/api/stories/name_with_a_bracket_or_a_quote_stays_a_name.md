# Name with a bracket or a quote stays a name

Ann names herself `Ann <3` on her profile and asks for the code that
confirms it is her; Authwall mails through Amazon SES. Mallory, in a
session of Ann's she borrowed, names Ann `a\" <mallory@evil.test>, \"b`
and asks for the same code, hoping it goes to her. The same through
Resend, Mailjet and a mail server of the operator's own.

## Expected

SES is handed `ann@corp.test` alone, whatever the name. Resend is handed
one mailbox, Ann's address, the name inside its quotes with its backslashes
and quotes escaped, so a reader of the address reads Mallory's words as the
name. Mailjet is handed the address and the name as two fields, as before.
A mail server is told Ann's address alone as the one the letter goes to, and
the letter's `To` has the name written as Resend's is.

## Why

Authwall built one string of the name and the address, and SES's mailer
read the address back out of it from the first `<`: for `Ann <3` it was
handed `3" <ann@corp.test`, which is no address, and a name with a
backslash came out the same way. The string also left a backslash in the
name unescaped, so the quotes closed early: by RFC 5322 Resend's
`"a\\" <mallory@evil.test>, \"b" <ann@corp.test>` names
`mallory@evil.test` first. Whether SES or Resend would have delivered to it
was not tried. The mailers now get the address and the name apart, and the
one string still built, Resend's, escapes both characters.

# Email folder missing a template stops the start

Ann reworded the sign-in mails and mounts her folder over
`design/emails` as docs/emails.md says, with a mailer on. She copied
the templates she edited and left out two she meant to get to later:
`magic-link.txt` and `magic-link-without-code.txt`.

## Before

Run on `d314cf9`: Authwall started and `/auth/health` answered 200. Bea
asked for a sign-in link: she was sent back to sign-in with "An error
occurred [req_…]", and nothing was sent. Only the log said why:
"ENOENT: no such file or directory, open
'…/design/emails/magic-link.txt'".

## Expected

The start stops with a non-zero exit, before it listens, on a line that
names every missing file and the folder: "The email folder has no
magic-link-without-code.txt, magic-link.txt: /app/design/emails (a
folder mounted over design/emails replaces it whole: docs/emails.md)".
A folder with every template starts as before, and so does one with
templates missing when no mailer is set, since no mail is ever sent.

## Why

A missing template fails only on the first mail that needs it, maybe
days later, and a person meets it, not the operator: the health check
answers 200 either way. Every template is looked for, not only those of
the flows on today: many mails go out whatever the flows (a new sign-in,
a changed password, a removed address), and a folder that holds all 33
is one an operator checks against the shipped one at a glance.

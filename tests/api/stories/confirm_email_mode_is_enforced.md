# Confirm-email mode decides what confirms

Ben runs Authwall with `AUTHWALL_CONFIRM_EMAIL=code`: the confirmation
mail carries only a code. His own mail templates are mounted over the
shipped ones, and his `confirm-email-without-link.txt`, copied from
`confirm-email.txt`, still prints `{{link}}`. Ann signs up and asks for
the confirmation mail.

## Expected

The link in the mail confirms nothing: its page says *"Email
verification link is disabled"*, and the address stays unconfirmed. The
refused link does not use up the request: the code from the same mail
confirms the address.

With `link` or `link_and_code` the link confirms, as before.

## Why

The confirmation link was accepted whatever the mode, though code mode
mails no link: a template that prints one, or a link read anywhere else,
confirmed the address all the same. The magic link already refuses its
link in code mode ("Sign-in by link is disabled"), and email
verification already refuses a code in link mode.

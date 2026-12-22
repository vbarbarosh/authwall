# Dead reset link says so as it opens

Ann forgot her password, asked for a link, and set a new one. A month later
she forgets it again, finds the old mail and opens its link. Another time
her mail app cuts the link short, or she opens it a day late.

## Expected

The page says "Invalid or expired reset link" as it opens, in place of the
form for a new password. "Ask for a new link" opens the page that mails one,
its address empty.

- One sentence for a link used, past its time or never sent, and no address
  with it: whoever holds an old link learns nothing about its account.
- A link that works opens the form as before. Asking changes nothing, so a
  mail filter that opens the link, and asks as the page does, spends nothing.
- One that runs out while the form stands open says so when Ann presses
  Update password, and leads her to a new link too.
- A link that could not be asked leaves the form: the server checks the link
  again when the password is sent.

## Why

The page showed the form whatever its link was worth. Ann typed a new
password twice, pressed the button, and only then read "Reset token already
used", with nothing pointing to a new link. The other mailed links, a
sign-in, the confirmation of an address and the two of an address change,
are asked as they open.

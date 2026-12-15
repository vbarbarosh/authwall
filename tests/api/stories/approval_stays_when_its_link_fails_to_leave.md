# An approval stays when its link fails to leave

Bea changes her address from `old@authwall.test` to `new@authwall.test`.
The approval goes to her old address, and she opens it. At that moment
the mail service fails, and the link for her new address never leaves.

## Expected

The approval page says "An error occurred" with the request's id. Bea
opens the same approval link again a minute later: it works, the link
goes to `new@authwall.test`, and the change goes through from it. The
approval is spent once the link has left, not before.

## Why

The approval was written as given before its link was mailed, and the
failed mail took the change with it: the same approval then read
"Invalid or expired approval link", and Bea had to ask for the change
again and wait for another approval mail. Now a link that fails to leave
gives the approval back, as it was before she opened it.

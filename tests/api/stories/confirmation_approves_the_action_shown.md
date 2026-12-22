# A confirmation approves the action the owner was shown

Ann asks to remove her address. Her page says "confirm it is you" for that
removal, and she starts typing her password. The session keeps one waiting
ask. Before she presses the button, someone who holds a copy of her session
cookie posts a request for a personal access token: the session's ask is now
the token.

## Expected

Ann's password approves nothing. Her page told the server which ask it showed
(`confirmation_uid`, the ask's `uid` in the status answer), the server's ask
is another one, and she reads "Nothing was confirmed: another action is now
waiting, check what it is before you confirm" above the ask that waits now.
No token is made. When she starts her removal again and confirms it, it goes
through, once.

- A page that showed no ask approves none either: an ask that arrived after
  the page was drawn is refused the same way. The page names its ask as
  it opens: on a slow line, a password typed at once confirms it.
- "Sign in again with Google" carries the ask too: the return from Google
  approves the one shown when Ann left, and no other. A link to Google that
  names no ask, one sent to Ann from elsewhere, approves none.
- An ask waits ten minutes. Left longer, it is shown no more, and a proof
  under it is answered "Nothing was confirmed: the action is no longer
  waiting, start it again" (AW-89).
- A code confirms in the browser that asked for it. Typed in another browser
  signed in to the account, it is an invalid code (AW-88).

## Why

The step exists so that a session alone cannot make a token, add an address
or remove the account. With one ask a session and a proof given for whatever
it held at that moment, a copied session needed only the owner to confirm
anything at all: a single request, sent while she typed, put its own action
under her password (AW-139). Two tabs of one browser did the same to each
other by accident.

# A stranger asking each minute leaves the owner a code

Authwall signs in by a code mailed (`AUTHWALL_MAGIC_LINK=code`). Someone who
knows `ann@authwall.test` asks for a sign-in code at it once a minute, from
a browser of their own. Ann asks for a code a moment after one of those
asks, and types the code from the mail she gets.

## Expected

Ann gets one mail, the one the stranger's ask sent, and its code signs her
in. Her browser asked within the minute of that mail: it is mailed nothing,
and it holds that mail's code. The stranger's wrong guesses spend none of
Ann's five tries.

Once the code signs Ann in, it is spent everywhere: in the stranger's
browser, in any browser that asked within its minute, and the link of its
mail (`link_and_code`). A browser that asks after it is handed nothing.
Ann's ask holds no longer than the mail's minute: a minute after the mail,
a new code is mailed. A mail that fails takes the code with it: asked again
at once, it is sent. In `link` mode there is no code to hand on; the link
signs Ann in.

## Why

An ask within the minute of an address's mail was answered with the notice
and nothing else: the code went to the browser that asked first. A stranger
who asked each minute kept Ann from ever holding a code, and in `code` mode
the mail carries no link (AW-138). The code is in Ann's mailbox, so a
browser that asks within its minute holds it.

Each browser holds the code in a row of its own, so a stranger's wrong
guesses never reach Ann's tries (AW-36). A stranger who asks within Ann's
minute holds her code too, and guesses at it; that gains nothing: asked a
minute later, his guesses were at a code mailed to Ann just the same, and
the address's ten wrong codes an hour cap both.

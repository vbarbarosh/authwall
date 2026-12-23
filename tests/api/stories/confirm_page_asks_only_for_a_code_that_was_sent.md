# The confirm page asks only for a code that was sent

Ann opens `/auth/confirm` from her browser's history. Another day she
removes an address from her account while the mail service is down. Then she
asks for a token within a minute of a code that went for something else, and
once she presses "Send a new code" three times.

## Expected

With no code to type, the page says "We can send a code to ann@…" and has
one button, "Send a code". It asks for the code, with its six boxes, only
while one mailed for what waits works in this browser: not one that failed
to leave, went for another action or to her other browser, is past its ten
minutes, was typed already or is used up by five wrong tries.

However often a button is pressed, one code goes: the button is busy till
the answer is here. Then the page asks for the code, the new one by that
name, its boxes empty and the first one ready to type in. The next code goes
a minute after the last. Till then the page says when, "Send a new one in 43
seconds", and has nothing to press. A code that ends while the page is open
takes its boxes with it.

`/auth/status` tells it in `confirm_code`, in seconds from its answer:
`expires_in_seconds`, how long the code to type here still works, 0 with
none, and `resend_in_seconds`, how long till another one can go. In seconds,
for a time would be read by the clock of Ann's computer, and a clock ten
minutes fast would hide a code that works. It is null for an account no code
can be mailed to, and for a personal access token.

## Why

"Enter the code we sent to ann@…" was fixed text. Ann waited for a mail
that never came, and "Send a new code" answered nothing, neither that one
went nor that it had to wait. Pressed three times it mailed three codes, of
which one worked, with nothing on the page to tell which.

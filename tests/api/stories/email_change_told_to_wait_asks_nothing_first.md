# An email change told to wait asks nothing first

Bea's account has no confirmed address, so an email change asks her to
confirm it is her before it goes. She moves to `bea@new.test`, confirms
with her password, and the link is mailed. The mail is slow, and twenty
seconds later she asks again. Another day Carl has asked for a move to
`bea@new.test` a moment before Bea does.

Ann's account has a confirmed address. In one tab she creates a token: the
page asks her to confirm it is her, and mails her a code. In another tab
she asks to move her address, which her current address approves. Then she
types the code in the first tab.

## Expected

Bea reads "Email change already requested, please wait" at once, and
nothing is asked of her: no code is mailed, no confirmation waits. Once the
minute is over she confirms it is her once, and the change goes through.
Should she confirm her address while the change waits for her to confirm
it is her, the change goes to that address to approve, and nothing waits
for a confirmation any more.

Ann's code confirms the token, and the token is created.

## Why

The change asked for the confirmation, and spent it, before it looked at
the minute: Bea confirmed it was her only to read "please wait", and once
the minute was over she was asked to confirm again. The change also
cleared every confirmation the session held, another tab's too: Ann's code
read "Nothing was confirmed: the action is no longer waiting, start it
again", and the token had to be asked for again. The minute is told
first now, and the change leaves another action's confirmation where it
waits.

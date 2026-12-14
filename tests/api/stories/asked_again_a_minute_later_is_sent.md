# Asked again a minute later, it is sent

Ann confirms it is her before an action, and the code she is mailed does
not come: it went to spam. A minute later she presses "Resend code". The
same day she asks to change her address to her new one; the link does not
come either, and a minute later she asks for it again.

## Expected

A minute after the first, the second code is sent, and so is the second
email change: the wait before asking again is 60 seconds, as the page says
when it refuses one sooner.

- A code, a link and an approval keep the time they were made at; their
  end is that time and their life.

## Why

The time a code or a link was made was written as its end: the date the
end was counted from was moved forward to it, and the row kept that one
date for both. The 60-second wait, counted from the time it was made, lasted
the code's whole life and a minute: "Code already sent, please wait" for 11
minutes, "Email change already requested, please wait" for 31.

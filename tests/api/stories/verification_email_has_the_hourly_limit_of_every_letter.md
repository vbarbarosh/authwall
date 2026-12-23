# The verification email has the hourly limit of every letter

Eve signs up with Vera's address. The account waits for Vera to confirm it,
and its page offers "request another email" a minute after the last one. A
script presses it each minute, all day.

## Expected

Vera gets no more than five of them an hour from Eve's computer. The sixth
request within the hour is answered "Too many requests, please try again
later", and nothing is mailed. It is the limit of every other request that
mails a letter: a sign-up, a password reset, a sign-in link, an address
added, an email change, a code to confirm it is you.

Each counts by itself, per client IP, and another computer has a count of its
own. Vera, who did sign up and waits for a letter that is late, can ask for
five more of them before she has to wait.

## Why

The other six had the limit; this one had the minute between two letters
alone. One computer could mail an address that never asked for anything about
60 times an hour, day and night, in Authwall's name and out of its mail
budget.

# A password reset is answered alike, at once

Mallory has a list of addresses and wants to know which have an account.
She asks for a password reset for `ann@authwall.test`, which Ann holds,
and for `nobody@authwall.test`, which nobody does, and times each
answer. The mail service takes 300 ms a mail that day; on another day it
is down. She also sends six asks for Ann at the same moment.

## Expected

Both asks get the same answer, the reset notice, in the same time: well
under the mail's 300 ms. Ann's mail goes out after the answer. With the
mail service down, both still read the notice and no error; the failure
is in the log and in Sentry with the request's id, for the operator, and
Ann asking again gets her mail once the service is back. The six asks at
once each read the notice, and Ann gets one mail.

## Why

The reset waited for the mail before it answered: an address with an
account answered in the mail's time, 305 ms against 4 ms, and a failed
mail answered "An error occurred" where an address with none read the
notice. Each told Mallory which addresses have an account, one request
an address. The answer now goes first, after the same lookups and the
same one write for every address; the link is made and mailed after it.
Two asks at the same moment then both found the minute free, on MySQL and
PostgreSQL, and both mailed: the first written mails, and the other is
kept as an ask within the minute.

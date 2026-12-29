# A letter asked at the same moment goes out once

Ann, about to connect Google, is asked to confirm it is her and presses
"Send a new code" three times before the page answers. Bea asks for a
sign-in email on her laptop and her phone at once. Mallory signs up with
Vera's address, and a script of hers asks Resend for its letter a hundred
times in the same second, and again a minute later.

## Expected

One letter goes: one code to Ann, one sign-in email to Bea, one
confirmation email a minute to Vera. The ask that is mailed is answered as
always; each of the others is told to wait, as one made a moment later is
("Code already sent, please wait"). The one code works. Both of Bea's
browsers read the sign-in email's notice, and each takes the code of the
email that went. An email change asked several times at once is approved
from one email; of two changes to two addresses, the one written last is
the one meant, and the other's link is refused.

## Why

The wait between two letters was read first, and the letter's row written
after, its code hashed in between: for a quarter of a second every ask
read that the wait was over, and each was mailed. Three presses sent
three codes, of which one worked; a hundred asks at once at Resend sent 13
letters on PostgreSQL and 6 on SQLite. Each ask now writes its row and
looks once more (`claim_resend_wait`): the first row written holds the
wait, and an ask that finds one before its own takes its own back. The
password reset, mailed after its answer, does the same with its events
(`is_password_reset_event_first`).

On MySQL and PostgreSQL two rows written in the same instant can still miss
each other, and two letters go, never one an ask. The story would meet that
by chance now and then, so here each row is written before the next.

# Ended session leaves the active sessions

Ann is signed in on her laptop and her phone. The laptop's session ends:
its expiry passes, or its 30 days from the sign-in run out while its
expiry is still ahead, as when the operator shortens the sessions' max age.
The laptop signs nobody in any more. On her phone Ann opens Active
sessions.

## Expected

The phone lists only the sessions that still sign someone in: the laptop
is gone from the list. While the laptop's session lasts, the list shows it.

## Why

The list read every row of the account's sessions. An ended row stays until
the prune deletes it, a day later by default and never with retention 0,
so the list showed it under Other sessions with a Revoke button. The list
now reads the rows the session store reads, both conditions together.

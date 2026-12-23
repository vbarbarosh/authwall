# Failed mail holds no wait

Bea signs in by a magic link. The mail service answers 500 once, as a
provider does for a moment in an outage; the next mail goes through.

## Expected

A mail that failed holds no wait: asked again at once, the magic link,
the verification link, the change's approval or its link, and the
confirmation code are sent. The failure is still shown, or only logged
where the browser must learn nothing: a magic link with sign-up closed,
and a welcome. A mail that was sent still holds the address's minute, and
a failure for one address holds no other.

## Why

The wait reads the address's rows of the last minute, and a row is written
before its mail. A mail that never left reached no one, nor did the token
in it, so its row goes with the failure (`send_email_or_remove_row`), and
what is left is what there was before the ask. The wrong-code budget is
counted from events, not rows, so a removed row gives back no tries.

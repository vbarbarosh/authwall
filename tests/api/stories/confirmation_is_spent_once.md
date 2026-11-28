# Confirmation covers the action that asked for it, once

Ann is asked "confirm it is you" before removing an address, types her
password, and is called away before she removes anything. Her laptop stays
signed in.

## Expected

The confirmation remembers what asked for it. Only that action accepts it,
within the ten minutes, and using it spends it: a second token asks again,
and a Google account linked by someone else asks again, though Ann has just
confirmed. Spent once means once even when Ann's browser sends the form twice
at the same moment: one token is made, and the other request is asked again
(AW-107).

## Why

Ann confirmed one thing. A borrowed session must not inherit her yes for
anything else.

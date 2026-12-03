# Profile rows fit a phone

Dana signed up with an address she mistyped: 60 characters, no space.
She has not confirmed it.
On her 320 px phone she opens her profile to fix it.

## Expected

The Email row shows its label and the whole address,
wrapped where the row ends, so she finds the typo to the last letter.
Unverified, Verify →, Change and Remove wrap under it.
No part of a row of the profile lies over another or leaves the screen:
her name, Upload photo, the providers with Connect, her sessions link.
At 1280 px a short address keeps its badge and buttons beside it.
A longer one takes the whole row, the buttons under it.
Her sessions and tokens hold the same way:
a long IPv6 address breaks across lines,
a long token label ends in an ellipsis, the whole one in its tooltip.

## Why

Each row is a logo, then a text column and its actions.
The badge and buttons never shrink;
the text column had no width of its own.
It got what was left: nothing beside four of them.
Its label ran under the first badge.
Now the badge and buttons are one group.
The group stands beside the text while the whole text fits,
and under it, on a line of its own, when it would cut the text.
An address is shown whole, never cut:
a typo may sit anywhere in it, and a phone shows no tooltip.
The browser spec: `tests/playwright/profile-rows-fit-a-phone.spec.js`.

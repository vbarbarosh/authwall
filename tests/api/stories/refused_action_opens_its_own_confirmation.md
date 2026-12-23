# A refused action opens its own confirmation

Ann's account has no address yet. She adds `tpyo.ann@corp.example`, is asked
to confirm it is her, gives her password, and only then sees the typo. She
types the right address and presses Add again.

## Expected

The page opens "Confirm it is you" for the right address, as it did for the
first: "Adding ann@corp.example needs the owner: confirm it is you, then add
it again". So does every action that needs the owner, whatever was confirmed
before it: a token, a first password, the account's removal, an address added,
removed or changed, a provider disconnected. The account's removal, left
after its password and pressed again, goes on at its second step.

An action refused for a reason of its own says that reason. It does so while
the same action, asked before, still waits to be confirmed: Ann types
`ann-at-corp` after an ask she left, and reads "Invalid email".

The refusal itself tells which of the two it is. The page's post is answered
`{"error": …, "is_confirmation_asked": true}` when the action waits for its
owner, and `false` for every other refusal.

## Why

A confirmation covers one action, so the second address needs its own. The
page did not ask why its post was refused: it looked at what the session
held. With anything confirmed in the last ten minutes it took the refusal for
another reason and showed it as an error, "Confirm it is you before adding an
email", with nowhere to do so till the ten minutes were over. With the same
action still waiting it opened the confirmation of the old ask, and the
reason of the new refusal was never seen.

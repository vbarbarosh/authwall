# A claim that fails halfway takes nothing

An address an account never confirmed yields to whoever claims it, past the
confirmation window or to a proof of the mailbox
([pending_address_yields_to_its_owner.md](pending_address_yields_to_its_owner.md)).
Each time below the database fails halfway through the claim: the other
account has let go of the address, then the claim's own new address, or the
removal of the old one, is refused.

- Sid typed Vera's address when he signed up, where nobody is asked to
  confirm, and put up a photo. Vera types her sign-in code and answers
  "Start a new account".
- Sid typed Ann's work address when he signed up, where a confirmed email
  is required, and never confirmed it. Ann moves her account to that
  address and presses *Change anyway* on the link mailed there. Another
  time, a recovery of Ann's account ends the link between her click and
  the change.
- Bea adds `pat@corp.test`, which Pat signed up with where a confirmed
  email is required, and never confirmed.
- Ann signs in with GitHub for the first time, GitHub vouching for
  `ann@home.test`, which Pat signed up with beside his username and never
  confirmed.
- Ann connects GitHub to her account, GitHub vouching for her address and
  a second one.
- Sid, who signs in with GitHub, added Vera's address; Vera answers "Not my
  account" on the verification link.

## Expected

Nothing of the claim stays: the other account keeps the address, Sid's
account its photo, Ann's account has no GitHub, and the link or code is not
spent. The person reads an error, does the same again, and the claim goes
through then, the other account letting go of the address as it does. The
link a recovery ended reads "Invalid or expired email change link", and
Sid keeps his account.

## Why

The address was let go, and an account left with nothing to sign in with
was removed, in a step of its own before the claim's: a claim that failed
after it had taken the address from the other account for nobody, and Sid,
who had no other way in, could not sign in again. An email change let the
address go before it spent its link: a link a recovery ended in between
was refused once Sid's account was gone. Where the claim did run
in one transaction, the photo of the account it removed was deleted before
it committed: the rows came back, and the photo did not. A connect added
GitHub first and its addresses after, so the next try was answered "already
connected" and the addresses were never added. A "Not my account" spent the
link first, so the next try read "Invalid or expired verification link".
Each claim now takes the address in its own transaction, and the photo goes
once it has committed (AW-125).

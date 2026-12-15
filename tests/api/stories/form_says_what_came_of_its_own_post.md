# A form says what came of its own post

Ann has her profile open in two tabs. In the first she types a name of 101
letters and presses "Save changes"; the second tab reloads just then. She
types a wrong current password in the password form, and later saves her
name on a hotel's Wi-Fi, whose portal answers in Authwall's place. She
chooses a text file as her photo, is told it is no photo, and saves her
name next. She saves her name twice within three seconds, then saves one
too long. She pastes 150,000 letters into Display name by mistake and
saves. Signed out, she types the code of a sign-in mail to an address
another account holds unconfirmed. With scripts off, she saves a name too
long once more, and the 150,000 letters too.

## Expected

- The tab she saved in says "Display name must be at most 100 characters"
  under its form, never "Profile saved."; the other tab says nothing.
- The wrong password is told under the password form that sent it.
- A save the portal answered, with its page, a redirect or its own error,
  reads "The request did not go through, try again", with the error's
  status when there is one, never "Profile saved."; a token asked for
  that way is not shown either.
- The refused photo is no longer chosen, her initials are back, and her
  name saved next goes alone and is saved.
- One banner at a time under a form: "Profile saved." is gone when a
  refusal shows, and the red error is gone when "Profile saved." shows.
  The banner of her second save stands its own three seconds.
- The 150,000 letters read "The form is too large to send: shorten what
  you typed" under the form, and her name stays as it was.
- The code form asks whether that account is hers, under the code, and
  no other tab or page asks it.
- With scripts off, the page she lands on says the name is too long, as
  before, and that the form is too large to send.

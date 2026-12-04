# Profile photo removed, initials come back

Ann saves a photo on her profile, the wrong one. She wants it gone.

## Expected

Under "Upload photo", while a photo is set, the profile offers "Remove
photo". A click takes the photo away at once: the initials come back,
with no reload, and stay after one. The photo's old address no longer
serves it. A picture that came from Google or GitHub at sign-up is
taken away the same way.

## Why

A photo could be replaced but never taken away: the profile offered
"Upload photo" alone, and the photo stayed at its address, served to
anyone who had it, until the account was removed. `POST /auth/profile`
now takes `remove_avatar=1`: the stored file goes, a file already gone
is no error, and `avatar_url` becomes empty. The save leaves its
`avatar_updated` event, as an upload does. The file goes only once the
save's other checks passed: a save refused for a wrong current password
keeps the photo, address and file.

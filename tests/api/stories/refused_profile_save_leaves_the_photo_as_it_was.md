# A refused profile save leaves the photo as it was

Ann's profile has her photo. A script of hers, or a theme's page, posts
the profile form whole: a new photo and a password change in one save.
She types her current password wrong, or her password changed on her
phone a moment before. Someone who holds her session but not her
password posts the same form, with a guess or with no current password.
Bea, with no photo yet, has such a save refused, or saves a file that is
no image.

## Expected

The save is refused in words, and Ann's photo stays as it was: the same
file at the same address, and no `avatar_updated` event. A save that
removes the photo and is refused keeps it too. Bea's refused save leaves
nothing in `data/uploads`: no photo, no folder, no temporary file. A
save that passes writes the new photo with the rest of it, and a photo
removed takes its folder along.

A good photo that cannot be written, on a full disk or into a folder of
another owner, is the server's failure: Bea is told "An error occurred"
with the request's id, and nothing of the save is kept. "Invalid image"
is for a picture that cannot be read.

## Why

The photo was written over the stored one as soon as it was decoded,
before the current password, the confirmation and the transaction that
writes the rest of the save were checked. A refusal after that left the
new photo at the old address, with no event to record it: a person with
the session alone changed it with no trace, and Bea's refused photo
stayed at an address nothing linked to. Its folder was made before the
image was decoded, so a file that is no image left an empty one. A photo
removed lost its file before that transaction, which could still refuse
the save and keep the photo's address. The shipped page posts a password
from a form of its own, so it never met this; a script, a theme's page
or a stolen session did.

The photo is decoded into memory now, and written, or removed with its
folder, as the last step of the save's transaction: a refusal before it
writes nothing, and a file that cannot be written undoes the rows.

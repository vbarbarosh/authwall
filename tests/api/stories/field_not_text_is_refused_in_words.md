# Field not text is refused in words

Mallory sends Authwall's forms by hand, with JSON the page never
sends: a sign-in whose username is the number 12345678 or whose
password is `true`, a password change whose current password is a
number, a session revoke whose uid is a list, a display name that is
an object.

## Before

Run on `bb27d3e`: the two sign-ins, the password change and the
revoke each answered "An error occurred [req_…]", an exception for
Sentry each time (`username.includes is not a function` and the
like). The display name was saved as "[object Object]", with no error.

## Expected

Each is refused in words before any route reads it: "Every field must
be text", and nothing changes: no sign-in, the password and the
display name as they were. A wrong password still answers "Invalid
username or password", and a sign-in with text works as before.

## Why

Every field the pages post is text, so anything else was sent by hand.
One check after the session, for every form of `/auth`, and again after
a photo upload's own parser, covers the routes there are and the ones
to come (AW-41). Its words never repeat the field's name, which the
sender chose and the page would show.

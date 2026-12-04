# Wrong password keeps the name typed

Ann types her name, `ann`, and a wrong password on the sign-in page, and
presses Sign in.

## Expected

The page answers "Invalid username or password", her name still in its
field and the password field empty: she types only the password again.
The next load of the page starts with both fields empty, as before.

## Why

The sign-in form posts itself, and the page is drawn afresh after the
answer: the error came back through `/auth/status`, the name did not,
and Ann typed it again. The page now keeps the name in its tab for that
one load. The app behind Authwall shares that storage and learns nothing
new from it: `/auth/status` already tells its scripts who signs in. A
browser that refuses storage answers as before, the field empty.

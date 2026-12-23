# A form that takes a new password says how long it must be

Ann runs Authwall with `AUTHWALL_PASSWORD_MIN=12`. Bea signs up. She types a
password of 10 characters, twice.

## Expected

"At least 12 characters" stands under the field before she types. The bar
under it stays red, at its first third, until the password has 12. If she
sends 10 all the same, the form says "Password must be at least 12
characters" at once, on that field, and nothing leaves the page. A screen
reader reads the length with the field, and a browser that offers a password
makes one long enough.

The same where a reset link sets a new password, and on the profile.

## Why

`/auth/status` named the minimum all along, and no form read it. The field
asked for "a strong password", the bar called 10 characters strong, full and
green, and the answer came after the password was typed twice and sent. Under
the usual minimum of 8 the bar called 6 characters fair.

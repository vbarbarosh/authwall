# Back after a sign-in shows no password

Ann signs in at the office and lands on `/wiki/salaries`. She leaves her
desk for a minute. Mallory sits down at it and presses the browser's Back
button. Another day Ann has just signed up, and Mallory does the same.

## Expected

Mallory is back on `/wiki/salaries`, the page Ann signed in for, and no form
Ann typed her password in comes back.

Every page of Authwall's says `Cache-Control: no-store`, to a visitor and to
someone signed in: the browser keeps no copy, and Back asks for the page
again. The answer takes someone signed in from the sign-in form to where
they were going.

## Why

A browser keeps the page it leaves, whole, for Back: what was typed in it
too. The form came back with Ann's name and her password in it, for as long
as the browser held the page, some minutes. Mallory at that desk had Ann's
session already. The password is more: it signs in from anywhere, and it is
what "Confirm it is you" asks for before an account changes hands.

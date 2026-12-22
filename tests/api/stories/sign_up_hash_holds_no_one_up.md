# Sign-up hash holds no one up

A company tells everyone about its new app, and twenty people sign up at
the same moment. Ann, signed in already, opens a page of the app.

## Expected

Her page is answered at once, as on any other day, while the twenty
passwords are hashed. A sign-up holds a connection to the database for
what it writes, never for its hash.

## Why

A sign-up hashed its password inside its database transaction. SQLite has
one connection, so every other request waited for that hash: with twenty
sign-ups at once Ann's page took 3.5 seconds. On PostgreSQL and MySQL each
sign-up held one of the pool's ten. The hash is made before the
transaction now, as a reset, a password change and the profile make
theirs, and the function that saves a new user takes only a hash.

# Handler left unmounted never ships

Dan writes a handler that answers every row of the users and sessions
tables, for his own debugging, and keeps it off by commenting out the
line of `create_app.js` that mounts it.

## Expected

The tests fail, naming his file: a table of `src/routes/` is one
`create_app.js` mounts, behind its own switch if it has one, or it is
not in the source. Mounted, it is in the routes a review reads;
removed, it is in no image.

## Why

`GET /auth/dev` answered every user, session, identity, reset token and
magic link with no sign-in asked, and it was kept off by a comment
alone. The file was in every image, one uncommented line from answering
anyone who asked, in a fork or in a debugging session left behind.

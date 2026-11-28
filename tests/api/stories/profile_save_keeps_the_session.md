# Profile save keeps the session

Ann signed in 29 days ago. She saves her name on the profile, with a
page of the app open that holds a WebSocket through Authwall. Mallory,
who copied Ann's cookie, could save the profile every few weeks too.

## Expected

The save keeps the session: the same session and cookie, still signed
in, Ann's name saved. It ends 30 days after the sign-in, as one only
read does, and the open WebSocket stays open. A password change still
makes a new session, as a sign-in does: it proved the password and ended
every other session.

## Why

docs/config.md promises "A session ends 30 days after sign-in however
often it is used". A save changes nothing a session holds (its user, its
address, its CSRF token), so it has no reason to make a new one, and a
new one would restart the 30 days and cut the person's own live
connection.

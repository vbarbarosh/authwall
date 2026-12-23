# The examples seed no password anyone can read

Olga copies the recipe "Bootstrap an admin user" and starts Authwall with
it as it stands. Ben takes "The full setup" for his team. Ann copies the
`users.csv` of "From a file of users" and forgets to put her hashes in.

## Expected

- Olga's `admin` has a password made on her machine by the recipe's first
  line and kept in `seed.env`. The same lines run again keep it.
- Ben's stack does not start until `ADMIN_PASSWORD` is in his `.env`:
  `docker compose` stops and says so.
- Ann's start stops and names the first user: `<alice's hash>` is no
  bcrypt hash.
- No other example of a seed, in `docs/` or `.env.example`, holds a
  password or a hash: each has a placeholder in its place.

## Why

The recipes seeded `admin:change-me`, and `alice` and `bob` by two hashes
with their passwords written below. Whoever has read the docs knew the
name and the password of an instance started from one as it was, and a
seed changes nothing for a user already there, so the password stayed
until the person changed it (AW-159).

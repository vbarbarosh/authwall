# App never reaches the database

The operator starts from the repository's `docker-compose.yaml`, or a recipe
with Postgres, and swaps the demo upstream for their own app.

## Expected

The database sits on a network of its own, `db`, marked internal, which only
Authwall joins. The app stays on the default network with Authwall, and
reaches neither the database nor the internet through `db`. Sign-in through
the upstream works as before.

Each stack takes its database password from `DB_PASSWORD` in `.env`, which
the walkthrough's step 2 makes at random; MySQL's root gets a random one. No
password is written in the file, and a stack started without the line stops
at `docker compose up`, saying what to put in `.env`.

## Why

Only Authwall reads the database. A network is the cheapest wall a Compose
file can draw. A password in the file is every copy's password: whoever later
adds a service to `db`, or publishes the database's port, opens it to anyone
who read the file.

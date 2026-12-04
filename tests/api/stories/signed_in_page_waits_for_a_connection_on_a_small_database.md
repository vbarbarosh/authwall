# Signed-in page waits for a connection on a small database

Ann runs Authwall on a managed PostgreSQL or MySQL whose user is allowed 3
connections. Paula is signed in and opens a page of the app that asks for
30 things at once.

## Expected

Each of the 30 requests reaches the app, Paula signed in; the page loads a
little later while the copy waits for a connection it holds. A wrong
password still stops the start with the database's own words, at the first
attempt.

## Why

A copy opens up to 10 connections under load. A database that allows fewer
turned the next one away, and knex failed the request that asked for it at
once: its session could not be read, and the page went to the sign-in page
as if Paula had signed out ("Acquire connection error" in the log). The
server's pool now waits for a connection it holds. The start asks with a
connection of its own, outside the pool: a wrong password is named at once,
not after a minute as a pool "probably full".

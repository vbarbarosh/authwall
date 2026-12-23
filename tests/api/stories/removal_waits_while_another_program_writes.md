# Removal waits while another program writes

Authwall runs on SQLite. The administrator sets a password with one of
Authwall's commands, which writes to the database file. At that moment Ann
removes an address from her profile. In the test a program of its own
writes for a third of a second.

## Expected

The address is gone a moment later, and Ann reads no error: its removal
waits until the command has written.

## Why

SQLite lets one program write at a time. Another waits for its turn, up to
5 seconds, but only where its transaction has read nothing yet. A removal
first reads what is left to sign in with, then deletes: the delete was
refused at once, "database is locked", and the page said "An error
occurred" with the address still there. So was a provider's disconnect,
when the command began between its two steps. Sign-up and the others wrote
first, each arranged so by hand. Every transaction now asks for its turn
as it begins, before it reads.

MySQL and PostgreSQL lock a row, not the file, and wait for it wherever the
transaction is: the story runs on SQLite alone.

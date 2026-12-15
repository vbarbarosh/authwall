# Password hash takes the password unseen

Olga adds a seed user to `AUTHWALL_SEED_FILE` and needs the hash of its
password. She runs `bin/password-hash` on a server where others have
accounts too, and her deploy script runs it with the password piped in.

## Expected

At a terminal it asks `Password: `, then `Password again: `, shows
nothing as she types, Backspace takes back a character, and it prints
the hash alone on stdout; two that differ are refused, with no hash, so
a typo she cannot see never makes the hash of a password nobody knows.
Piped in, one line, it prints the hash of that line, its line ending
dropped. A password on its command line is refused, with no hash, by a
line that says how to give it instead; so is nothing piped in, saying
how to type it or pipe it in a container, and two lines piped in.

## Why

It took the password from its command line, where `ps` showed it to
every user of the machine while bcrypt ran, and the shell's history
kept it for good.

# Password is set by the administrator

Olga runs Authwall for five people, with no mail service. Bob forgot his
password. The reset goes by mail, so the page offers him none, and his
entry in the seed changes nothing: his account is there already.

## Expected

Olga runs `bin/password-set bob`. It names the account first: its name,
its uid, when it was made, and each address, username and provider that
opens it. Then it asks for the new password twice, at prompts that show
nothing, or takes it piped in, on one line. It says the password is set
and how many sessions and tokens ended.

Bob signs in with the new password, and with the old one no more. All
that the old one vouched for is over, as after a reset by mail: his
sessions, his personal access tokens, the links and codes on their way,
the marks of the browsers that signed in before, and the wrong tries
counted against his names, so he is not kept waiting. No mail goes out.
His sign-in history says his password was changed by the administrator.

Olga names the account by an address, a username, or the uid the app gets
in `X-Auth-User`. Where one name fits two accounts, for a username may
spell another account's uid, both are named and nothing is changed. A
name no account has is said so.

Mallory signed up with Ann's address and never confirmed it, then
connected her own GitHub. Olga asks for `ann@authwall.test` and reads
"not confirmed" beside the address, and Mallory's GitHub under it, before
she types anything. What a person typed as their name is shown with its
control characters written out, so it moves nothing on her terminal.

Refused, with nothing changed:

- a password on the command line, where `ps` and the shell's history show
  it;
- two passwords that differ, none, or two lines piped in;
- one the page would refuse: too short, or longer than bcrypt reads;
- an account no password signs in: passwords are off, or on for the other
  kind of name only, or it has a provider alone. The command says so
  before it asks for a password, and names the setting;
- a database file that is not there, or one Authwall never started on. No
  empty file is left behind.

## Why

With no mail service nobody could set a new password, the administrator
neither: the way out was the hash, written into the database by hand,
with every old session left alive.

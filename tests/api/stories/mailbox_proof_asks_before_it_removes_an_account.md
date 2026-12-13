# A proof of the mailbox asks before it removes an account

Ann signs up with `ann@corp.test` and a password, where no confirmation
is asked. She is in at once and uses the app; nothing asks her to
confirm the address. Weeks later she asks for a magic link, or presses
Continue with Google, which vouches for the same address.

## Expected

Nothing is removed. The page of the link says: "An account already uses
this address and never confirmed it. Yours? Sign in with its password
and confirm the address. Not yours? Start a new account: that one is
removed." Its buttons are "Sign in with password" and "Start a new
account". Ann signs in with her password: the same account, the same
user id.

Someone whose address a stranger signed up with presses "Start a new
account": the stranger's account is removed, and she is in an account
of her own with the address confirmed.

The mailed code asks the same on the code page; its "Start a new
account" sends the same code once more, where one try is allowed too.
After a provider the sign-in page asks, naming the provider, and its
"Start a new account" goes through the provider once more. A provider
start that carries no uid of that ask, or a made one, removes nothing
and is asked again.

The ask is the same where a confirmed address is required. An account
with another way in, a username or a provider, is asked nothing: the
address leaves it, and it stays.

## Why

An address nobody confirmed proves nothing, so a proof of the mailbox
never enters the account that holds it: it takes the address and starts
clean (`matching_email_never_links_a_provider.md`), and the account left
with nothing to sign in with is removed. Authwall cannot tell Ann from a
stranger who took her address: both are an account with a password and
an unconfirmed address. Unasked, Ann lost her account and its user id
without a word, and her password stopped working.
The choice is shown only past the proof, a link, a code or a provider's
word, so it tells nothing to someone who does not read the mailbox.

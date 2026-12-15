# Provider name is kept as a profile name is

Bea signs up with Continue with Google. Her Google name, which whoever
holds a Google account writes, has line breaks in it:
`Security Team`, a blank line, `Your account is locked. Call +1 555 0100.`
Ann's GitHub name is 300 characters long, and Cai's Google photo address
600. Dan's name is only spaces and tabs.

## Expected

On every engine each sign-up goes through. Bea's account is named
`Security TeamYour account is locked. Call +1 555 0100.`, and her welcome
greets her by it on one line. Ann's name is its first 100 characters, the
most a profile takes, each kept whole. Cai's account has no photo, and Dan's
no name. A photo address that fits is kept as before.

## Why

The provider's name and photo address went into the account as they came.
A name with line breaks reached the greeting of every mail with them, and a
name or a photo address over its column failed the sign-up with "An error
occurred" on MySQL and PostgreSQL. A name the profile takes loses its
control characters and is refused past 100 characters; a provider's is
cut there, since nobody is asked, and a photo address too long to keep is
left out.

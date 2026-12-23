# Page opened by its address tells what is so

Mallory sends Ann a link to the Authwall of Ann's own team:
`/auth/magic-link/sent?email=your account is locked. Call 555 0100 to unlock it`.
Ben finds `/auth/email-change/success` in his browser's history and opens it.
Cora keeps a bookmark of `/auth/magic-link`, and sign-in by email has been
turned off since.

## Expected

A page that says something was done stands in the tab where it was done, and
in no other.

- Opened by its address alone, the notice of a letter opens the form that
  asks for one, and a notice about an address the profile, or sign-in with
  nobody signed in. Ann reads "Passwordless sign in", and none of Mallory's
  words: `?email=` fills the field of a form, with an address alone, as the
  mails' reset link does.
- In the tab of the post that did it, the notice and the address it names
  stay through a reload, Back and Forward: a phone reloads the page of one
  who comes back from the mail app. Another letter asked from there goes to
  the same address, typed already.
- "Check your email" at the verify step stands while a letter waits for an
  address of the account, whoever opened it: a sign-up with a provider lands
  there. With every address confirmed, both pages of that step go on to the
  page the person was held on, or to the profile.
- Back from "Email verified!" asks its link again, and the page says that it
  is spent.
- The page of a way in that is off, as Cora's, goes to sign-in, or to the
  profile of one who is signed in; so does a page that mails, where there is
  no mailer. A mailed link of such a way in says "This link cannot be used
  here".
- The demo bar still draws every view, and a reload keeps the one it drew.

## Why

The page drew the view its address names, whatever had happened: "We've sent
a password reset link to your email", "Email verified!" or "Email updated",
signed in or not, and Ben wondered who had changed his address. The address
in a notice came from `?email=`, any words at all, so a link to the real site
carried its sender's sentence. The notice Ann had asked for herself lost her
address when the page reloaded, and read "your email". Cora's page kept its
form, whose button led to sign-in with no word, or read "The request did not
go through (HTTP 404), try again".

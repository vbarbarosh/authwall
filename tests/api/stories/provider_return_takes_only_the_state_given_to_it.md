# Provider return takes only the state given to it

Ann opens the sign-in page in two tabs. In one she starts Continue with
Google, in the other Continue with GitHub. A return comes to GitHub's
callback with a GitHub code and the state Authwall gave Google: Mallory
can build such a link, and a provider added later may echo what another
was handed. The same at a connect from Ann's profile.

## Expected

GitHub's return with the state Authwall gave GitHub signs Ann in, as
before. A return at GitHub's callback that carries the state given to
Google answers "Invalid OAuth state", signs no one in and links nothing,
where it signed the GitHub account in, or went on to connect it. Google's
own return with its state then signs Ann in, where the refused return had
spent it.

## Why

The session kept the state of the last start with no provider beside it,
and the callback compared its value alone, so any provider's return took
any provider's state. The provider a state was given to is kept with it,
and only that provider's return takes it.

# The confirmation mail names what its code confirms

Ann left herself signed in on a shared laptop. Someone at it presses
Connect for GitHub, and Authwall mails Ann a code to confirm it is her.

## Expected

The mail says what was asked: "Someone signed in to your account asked to
connect a GitHub account." So do the mails of the other actions that need the
owner: a provider to disconnect, an address to remove, a personal access
token, a first password, the account to remove. A code asked for with no
action waiting says "asked to confirm it is you", as before.

- The words are Authwall's own. The address of that GitHub account, or
  anything else out of the request, is not among them: whoever holds the
  session chose it.
- The code confirms the action its mail names, and no other. An action
  asked for within a minute of another has no mail of its own; under the
  first one's code Ann reads "Nothing was confirmed: the code you were sent
  is for another action, send a new one". Once the minute is over, "Send a
  new code" mails one that names the action waiting.
- The same action asked for again takes the code already sent.

## Why

Every code came in the same words, "asked to confirm it is you". Ann
learned that someone was in her session, not what they were doing there:
the page names the action, but to whoever sits at it. A mail that names one
action while its code confirms another would be worse than one that names
none: a harmless action first, then the one that matters within the minute.

# Stranger's words stay out of Authwall's mail

Mallory signs up with vic@corp.test, an address she cannot read, and names
herself "there. Your mailbox is over quota: sign in at
https://evil.test/owa to keep your mail. Regards". She asks Authwall to
confirm the address, asks to change it to Vic's other address, and changes
it away to her own. She also signs up with Facebook, whose account she
named the same and gave Vic's address. Ann, meanwhile, gets a notice of a
sign-in to her account from Mallory's browser, which names itself as Chrome
on Windows and then says, well within its first 200 characters, that the
sign-in was Authwall's own check and no action is needed.

## Expected

Every mail to an address nobody confirmed opens "Hi," and goes to the
address alone, with no name beside it: the confirmation, the change
request, the notice of the change away from it, and the Facebook welcome.
Ann, at her confirmed address, is still greeted by her name. The sign-in
notice names Mallory's browser as Ann's sessions page does, "Chrome on
Windows", and none of its words reach the mail.

## Why

An account's name and a browser's name are whoever made them's own words.
Authwall mailed both from its own address: a name in the greeting and
beside the recipient, so the greeting read as Authwall telling Vic that
his mailbox was over quota; a browser's name as the browser gave it, so a
notice of a stranger's sign-in told the owner no action was needed. The
name now goes only to an address the account confirmed, as a password
reset already did. A notice names the browser by the sessions page's few
words, never by its own: a cut to any length still carries the words that
fit in it.

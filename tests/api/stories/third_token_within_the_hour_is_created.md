# A third token within the hour is created

Authwall has personal access tokens on. Ann creates five tokens in an hour
from her browser, confirming it is her for each.

## Expected

Each of the five is created. The sixth is refused with "Too many requests,
please try again later", before she is asked to confirm it is her. A post
that was only asked to confirm creates no token and counts none: after ten
such posts Ann still creates five.

## Why

A token takes two posts: the first is answered "Confirm it is you", the
second, after the confirmation, creates it. The limit of five an hour counted
posts, so the third token of an hour was refused after Ann had confirmed it
(AW-145). It now counts tokens created. A post that only asks to confirm
mails at most one code a minute, as every confirmation does.

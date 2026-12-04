# Theme page from another release named at the start

Ann made her theme from the page of Authwall 1.17.3, as docs/themes.md
says, and mounts it over `design/public_html`. Today she upgrades
Authwall; her theme stays the old page.

## Expected

The start writes one line naming both releases and what to do, and goes
on: `[theme_page_from_another_release] ⚠️ page=1.17.3 server=1.18.0 make
the theme again from this release's spa.html: docs/themes.md`. A page
made before pages named their release is named `page=none`. A theme made
from this release's page starts with no such line.

## Why

A theme is a copy of the page and stays the release it was made from:
the fixes an upgrade brings to the page never reached Ann's, and its
footer showed the server's release, so nothing looked old. The page now
names its release in `<meta name="authwall-version">`, which
`bin/release` sets with the version it bumps.

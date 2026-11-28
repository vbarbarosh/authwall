# Sign-in page without JavaScript says why

Ann opens the app behind Authwall in Tor Browser at its Safest level,
which runs no JavaScript.
Authwall sends her to its sign-in page.

## Before

Run on `c60fb34`, with JavaScript off in Chromium, Firefox and WebKit:
`/auth/sign-in`, `/auth/sign-up` and `/auth/magic-link`
showed the padlock and the name "authwall" alone, on an empty page.
No form, and no word of why; Ann could only guess that Authwall is down.

## Expected

Under the logo, one line: "Turn on JavaScript to sign in."
It stands under the name, inside a phone's 320 px screen.
With JavaScript on, the line is never drawn and the page is as before.

## Why

Every page of Authwall is one file, `spa.html`,
whose script draws the form;
until it runs, a preloader with the logo covers the page.
Without a script nothing takes the preloader away.
A `<noscript>` line inside the preloader now says why.
A theme copied from `spa.html` keeps the line;
`docs/themes.md` asks a theme of its own to say the same.
The browser spec:
`tests/playwright/sign-in-without-javascript.spec.js`.

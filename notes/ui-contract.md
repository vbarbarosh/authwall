# UI Contract

This document defines the minimum stable contract for the auth SPA in
[`design/public_html/spa.html`](../design/public_html/spa.html).

The goal is to keep Playwright coverage small, durable, and focused on page
wiring rather than business logic that is already covered by API tests.

## Scope

The UI contract covers:

- route-to-view mapping
- presence of primary controls on core auth screens
- authenticated vs unauthenticated navigation outcomes
- stable test selectors for Playwright

The UI contract does not cover:

- exact visual styling
- exact marketing copy
- full API behavior
- email contents
- token and session correctness beyond user-visible outcomes

## Stable Routes

- `/auth/sign-in` renders the sign-in view
- `/auth/sign-up` renders the sign-up view when signup is enabled; when
  `actions.can_sign_up` is false it shows sign-in with no "Create one" link
- `/auth/profile` renders the profile view for an authenticated user
- `/auth/sessions` renders the sessions view for an authenticated user
- `/auth/sign-out` renders the sign-out view for an authenticated user
- `/auth/magic-link` renders the magic-link request view
- `/auth/magic-link/sent` renders the magic-link sent view after a request in
  the same tab, and the request view when opened by its address alone
- `/auth/email-verify` renders the verify request view: for an account with
  an address to confirm it sends the link; for one with no address at all
  it asks for one and adds it, the link going to it; with `?change=1`, for
  one held by an unconfirmed address, it holds that address in the form for
  the right one; for one whose addresses are all confirmed it goes on to its
  return, or to the profile
- `/auth/email-verify/sent` renders the verify sent view while a letter waits
  for an address of the account, and the verify request view with none

Unauthenticated navigation to authenticated routes may redirect to the sign-in
route. Playwright should assert the user-visible outcome, not the internal
redirect chain.

## Stable Selectors

The following `data-testid` values are the supported Playwright contract:

- `signin-view`
- `signin-form`
- `signin-username`
- `signin-password`
- `signin-csrf`
- `signin-submit`
- `signin-google`
- `signin-github`
- `signin-microsoft`
- `signin-facebook`
- `signin-twitter`
- `signin-discord`
- `signup-view`
- `signup-email-field`
- `signup-username-field`
- `signup-google`
- `signup-github`
- `signup-microsoft`
- `signup-facebook`
- `signup-twitter`
- `signup-discord`
- `preloader-word`
- `profile-view`
- `profile-connections`
- `profile-remove-account`
- `sessions-view`
- `sessions-current-badge`
- `signout-view`
- `signout-submit`
- `signin-error`
- `signin-not-mine`
- `magic-request-view`
- `magic-request-email`
- `magic-request-submit`
- `magic-sent-view`
- `magic-notice-title`
- `magic-notice-cooldown`
- `magic-notice-browser`
- `magic-notice-code`
- `magic-notice-retry`
- `magic-confirm-view`
- `magic-confirm-submit`
- `magic-confirm-error`
- `magic-confirm-not-mine`
- `email-verify-email`
- `email-verify-change-address`
- `email-verify-add-email`
- `email-verify-add-submit`
- `email-verify-sign-in-again`
- `email-verify-sent-email`
- `email-verify-sent-change-address`
- `profile-add-email-sign-in-again`
- `profile-error`
- `profile-not-mine`

## Oldest Browser

`.browserslistrc` names the oldest browsers the page opens in. Safari 12,
the browser of iOS 12, knows the least of them, so the page is written
for it:

- its script is ES2019: a word of newer JavaScript, `?.` or `??`, stops the
  whole script there, and the page stays at its logo
- a call Safari 12 lacks stands behind a check, as `Intl.Segmenter` does
- a `gap` stands in a grid; a flex row spaces its items with margins; a
  `<button>` is no grid there, so its icon has a margin
- `top`, `right`, `bottom` and `left`, not `inset`
- `word-wrap: break-word`, not `overflow-wrap`: Safari up to 15.6 keeps that
  on the first of several like elements alone

No browser of the browser suite is that old:
`tests/api/stories/ipad_with_ios_12_opens_the_sign_in_page.test.js`
reads the page as text, looks each tag, style and call of it up in MDN's
table of what each browser knows since when, and names each line with
something newer than the browsers of the file. To leave an old browser
behind, raise its version there: the test then lets in what the new one
brought. What is newer and does no harm stands in the test's `CHECKED`,
with the reason.

Two things pass unseen. The table is a package,
`@mdn/browser-compat-data`: update it with the others, for it knows
nothing newer than itself. And an old call used in a new way is an old name
to it: open the page in the old browser after such a change. What goes
wrong there gets its line in the test's tables, as `overflow-wrap` and
`scrollIntoView({block: 'nearest'})` have.

The documentation site opens in the same browsers:
`tests/playwright/docs-oldest-browsers.spec.js` reads its built pages, its
style and its scripts the same way, with a `CHECKED` of its own.

## Page Runs Its Own Script Alone

Each view is sent with a policy that lets in the page's own scripts and
styles, by a nonce made for it: markup that got into the page runs nothing
(`tests/api/stories/page_runs_its_own_script_alone.md`). The page is written
for it:

- a link or a button names the view it opens in `data-show-view`, or what it
  does in `data-action`, a name of `ACTIONS`; one listener on the document
  reads both
- no `onclick="…"`, no `style="…"` and no `javascript:` address, in the
  markup or in a string the script draws; a class instead, or
  `el.style.width = …`, which the policy lets through
- what stays hidden until the script shows it has `data-starts-hidden`
- what an element held comes back as its own nodes, not through `innerHTML`:
  a style the script had set comes back an attribute, and is refused

`src/helpers/page_view_from_html.test.js` looks the page through for the
second: the browser would leave each out, a dead button and no word of why.

## Primary Expectations

- The sign-in route exposes the sign-in form and an entry button for each provider that is on.
- With signup enabled, the sign-up route exposes the sign-up view and an entry button for each provider that is on.
- A page left for another is kept by no browser (`Cache-Control: no-store`):
  Back asks for it again, and someone signed in goes on from the sign-in and
  sign-up views to the return, or to their profile. No form comes back with a
  password in it.
- Unauthenticated navigation to `/auth/profile` resolves to the sign-in view.
- Unauthenticated navigation to `/auth/sessions` resolves to the sign-in view.
- Unauthenticated navigation to `/auth/sign-out` resolves to the sign-in view.
- An account view reached with nobody signed in, by Back, from the browser's
  cache or after a sign-out in another tab, resolves to the sign-in view too,
  with a return to it; the demo bar still shows every view.
- A change of view moves the focus to the view's `h1`, with no ring, and
  names the tab by it, as "Sign in - Authwall"; an `h1` whose words do not
  say what the view is for has a `data-title`. A page as it opens leaves the
  focus at its top. The views stand in one `main`, their parts under `h2`.
- A form posted after its page's session ended goes through with the new
  session's token. From an account view it acts for the account the view
  shows: with another one signed in since, nothing changes and the view shows
  that one; with nobody signed in, it resolves to the sign-in view. Both say
  so in the error banner.
- Failed sign-in keeps the user on the sign-in view and exposes an error banner.
- A double click is one press. Once its first half has sent a post, the second
  does nothing, wherever it lands: the answer may have moved the rows. A row's
  button whose post is on its way (`aria-disabled`) keeps the focus and takes
  no other press till the answer is in.
- A form shows the outcome of its own post, from that post's answer: another
  tab says nothing, and an answer that is not Authwall's is no success. One
  banner at a time: a success banner goes when the form posts again, stands
  three seconds, and never beside an error.
- An action that needs the owner opens the confirm view when the answer of its
  own post says that it waits for one, whatever was confirmed before. Refused
  for anything else it says so where it stands, though an older ask waits.
- Successful sign-in with `?return=` lands on that protected route.
- A sign-up whose address must be confirmed, with `?return=`, lands on the
  verify sent view, which keeps the return; the right code lands on that route.
  Send and an address added on the verify request view keep its return too.
- The magic-link request flow reaches the sent view after submission.
- A view that says something was done (a letter sent, an address confirmed or
  changed) is drawn in the history entry of the post that did it: a reload,
  Back and Forward keep it, with the address it names. Its address alone
  opens the view that does it, the profile or sign-in, and `?email=` fills a
  form's field, with an address alone. The demo bar draws each as it is, and
  a reload keeps it.
- A view whose way in is off, or that mails where there is no mailer, opens
  sign-in, or the profile of one who is signed in; a mailed link of it says
  "This link cannot be used here".
- Fresh and repeated magic-link requests show the same "Check your email" notice;
  it says that asking again within a minute sends nothing new and that a code
  works only in a browser that asked for it. Sending a new email keeps the address.
- A sign-in by link, by code or with a provider that would remove the account
  holding the address unconfirmed asks first, in the view's error banner: the
  link view offers Sign in with password and Start a new account, the code
  view and the sign-in view Start a new account under the banner. Nothing is
  removed before Start a new account.
- A page whose first question, `/auth/status`, Authwall does not answer says
  so at its preloader, `preloader-word`, after a failure or five seconds. It
  asks again after 1, 2, 4 and 8 seconds, then every 15, and opens by itself
  once the answer comes. A proxy's page, a gateway's JSON and a portal's page
  are no answer: Authwall's names its `flows`.
- A provider connected from the profile, and the link of an email change,
  ask the same: the profile shows Connect anyway under its error banner, the
  link view of the change Change anyway under its disabled button. Nothing is
  removed before either.
- Connect in a provider's row posts to `/auth/<provider>/connect` and opens the
  address the answer names, the provider's page. No link starts a connect:
  `/auth/<provider>?connect=1` opens the profile, its error banner saying that
  nothing was connected.
- The authenticated profile view exposes the connected identities section. A
  provider's row names its account by the address the provider gave,
  `provider_email` of `/auth/status`, and by the provider's own id, `value`,
  where it is null.
- The authenticated sessions view exposes the current-device state.
- The sign-out route is reachable after sign-in and can end the current session.
- A sign-out and an account's removal load the sign-in view anew, in the place
  of the page they were asked on: nothing of the account stays in the page, and
  Back goes to the page before.
- What a view had for its own time only goes with it: the passwords typed in it,
  and a new access token, told once. Back shows the view without them, its other
  fields as they were.
- An account with no email address, held where a confirmed one is required, is
  asked on the verify view for an address; adding it sends the link there.
- An account held by one unconfirmed address, which `/auth/status` names as
  `held_email`, sees that address on both verify views, with Change it
  under it; Change it, and Change on the profile, open the verify view's
  form with the address in it. The right one takes its place, and the link
  goes there. With no `held_email` the views name no address and offer no
  change.
- An add refused for a sign-in too old, on an account held at verification,
  offers Sign in again under the answer, on the verify view and the profile:
  it signs out and opens sign-in, which comes back to that view.
- The confirm view asks for a code only while one mailed for what waits works
  in this browser, as `confirm_code` of `/auth/status` says; with none it
  offers Send a code. Send a new code is there once the last one's minute is
  over; till then the view says when.
- The profile's photo is refused in words under Save changes, and nothing of
  that save is kept: "This photo is too large: up to 5 MB" over the limit,
  "Invalid image" for one that cannot be read, "Invalid file type" for a file
  that is no image.
- A name typed on the profile, or a photo chosen, waits for Save changes:
  another form's success leaves the name in its field and the photo in sight.
  Once saved, or the page loaded again, both show what is stored.
- Tab reaches every control of a view, and Enter works each one: nothing but
  a link with its address or a button acts on a click. The keyboard signs out
  from the footer of the profile, sessions and tokens views.
- Every text reads at 4.5 to 1 or more against what is behind it, 3 to 1 when
  large, a row under the pointer too; every field has an edge of 3 to 1.
- Enter in a field sends its form, as its main button would, and nothing more
  while that post is on its way. Every form posts to its route, so a browser
  that sends one without the script puts nothing typed in an address.
- A word longer than its line, an address, a name or a token, breaks inside
  its card. A text cut with an ellipsis has the whole of it in its tooltip.
- Every link and button shows the keyboard's focus as a 2 px ring of the
  primary colour, a field as its indigo border; forced colours draw both.
- Every error banner is an alert; a field the page's own check finds wrong is
  marked invalid and described by the banner until it goes. A save's notice
  and a token copied are a status. Each code box is named "Digit 1 of 6", in
  a group named by the words above it.
- A digit typed in a code box takes the place of the one it holds, and the
  focus goes to the next box; a letter changes nothing. A row of boxes wider
  than its card narrows to fit, up to nine of them; a longer code has one
  field.
- A click on a label goes to the field under it, or to the first box of a
  code.
- A person who asked their system for less motion is carried nowhere: a view
  opens in place, and a script that scrolls asks `prefers-reduced-motion`
  before it says `smooth`, for a browser slides on that word whatever they
  asked.
- A field that takes a new password says its least length under it, "At least
  8 characters", the number `/auth/status` names, and is described by it. A
  shorter one keeps the strength bar at its first third, and is refused with
  "Password must be at least 8 characters" before it is sent.
- Every field a person types in says what it is for, by `autocomplete`:
  `username`, `email`, `name`, `current-password`, `new-password`,
  `one-time-code`, or `off`.
- The strength bar is green for a password both long and mixed alone, and a
  word at its end says what its colour does: "Too short", "Easy to guess",
  "Could be stronger", "Strong". It is empty under an empty field, and is
  advice: the server asks for the least length only.

## Test Organization

The suite runs two servers of the app on one database: port 3000 requires
no confirmed address and holds nobody, port 3200 requires one, as a mailer
and the email flow do by default.

The Playwright suite in `tests/playwright/` holds a spec file for each flow
or part of the page, named for what it checks. The smoke of the two states:

- `tests/playwright/auth-anon.spec.js`
- `tests/playwright/auth-session.spec.js`

The `docs-*.spec.js` files check the documentation site. Shared helpers live
in `tests/playwright/sign_in_as_seeded_user.js`.

## Test Ownership

- API tests own auth correctness, redirects, CSRF, session semantics, and email behavior.
- Playwright tests own page rendering, selector stability, and a minimal end-to-end smoke path.

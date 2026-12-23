# Authentication UX Dictionary

The pages of the sign-in UI and the routes their forms post to. Each page
is a view of `design/public_html/spa.html`; the docs list them by flow
(`docs/sign-in-flows.md`, `docs/oauth-providers.md`).

| Page | What a person does there | Posts to |
|---|---|---|
| `/auth/sign-in` | Signs in with a username or an address and a password | `/auth/sign-in` |
| `/auth/sign-up` | Makes an account, while sign-up is open | `/auth/sign-up` |
| `/auth/sign-out` | Signs out, by its button | `/auth/sign-out` |
| `/auth/password-reset` | Forgot the password: asks for a reset link | `/auth/password-reset/request` |
| `/auth/password-reset/confirm` | Sets a new password with the link's token | `/auth/password-reset/confirm` |
| `/auth/magic-link` | Asks for a sign-in link or code | `/auth/magic-link/request` |
| `/auth/magic-link/confirm` | Opens the mailed link, or types the code | `/auth/magic-link/confirm/open`, `/auth/magic-link/confirm` |
| `/auth/email-verify` | Asks for the link that confirms an address | `/auth/email-verify/request` |
| `/auth/email-verify/confirm` | Opens the mailed link, or types the code | `/auth/email-verify/confirm/open`, `/auth/email-verify/confirm` |
| `/auth/email-change/request` | Asks to move the account to a new address | `/auth/email-change/request` |
| `/auth/email-change/approve` | The old address approves the move | `/auth/email-change/approve/open` |
| `/auth/email-change/confirm` | The new address confirms the move | `/auth/email-change/confirm/open` |
| `/auth/confirm` | Confirm it is you, before an action a session alone must not take | `/auth/confirm/request`, `/auth/confirm` |
| `/auth/profile` | Name, photo, addresses, password, providers, removing the account | `/auth/profile`, `/auth/change-password`, `/auth/email/add`, `/auth/email/remove`, `/auth/<provider>/connect`, `/auth/<provider>/disconnect`, `/auth/account/remove` |
| `/auth/sessions` | Sees and ends the account's sessions | `/auth/sessions/revoke`, `/auth/sessions/revoke-all` |
| `/auth/personal-access-tokens` | Creates and revokes tokens | `/auth/personal-access-tokens`, `/auth/personal-access-tokens/revoke` |

`GET /auth/status` is what every page reads first: who is signed in, the
flows that are on, and the form token. A provider sign-in starts at
`GET /auth/<provider>` and comes back to `GET /auth/<provider>/callback`.

Nothing signs in, confirms or changes on a GET: a mailed link opens a page
whose button posts, so a mail scanner that opens the link spends nothing.
Each of those pages, the reset's too, first asks `GET <its path>/open`
whether the link still works, and says so when it does not.

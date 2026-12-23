# OAuth providers

Authwall can sign users in through six OAuth providers: **Google**, **GitHub**,
**Microsoft**, **Facebook**, **X** (formerly Twitter), and **Discord**.

This page covers the provider-side setup — where to register an application and
what to copy back. For the environment variables themselves, see the
[configuration reference](config.md).

## How OAuth sign-in works

Each provider exposes four routes:

| Route                         | Method | Purpose                                                |
|-------------------------------|--------|--------------------------------------------------------|
| `/auth/<provider>`            | GET    | Start sign-in (or sign-up)                             |
| `/auth/<provider>/callback`   | GET    | Where the provider sends the user back                 |
| `/auth/<provider>/connect`    | POST   | Start linking the provider to the signed-in account    |
| `/auth/<provider>/disconnect` | POST   | Unlink the provider from the signed-in account         |

`<provider>` is one of `google`, `github`, `microsoft`, `facebook`, `twitter`,
`discord`.

A few behaviors are the same for every provider:

- **PKCE** — Authwall uses the authorization-code flow with PKCE (`S256`) and a
  `state` value, kept in the session for the provider it was given to: the
  return of any other provider with it is refused. You do not configure
  anything for this.
- **Sign in vs. connect** — visiting `/auth/<provider>` signs the user in,
  creating an account on first use. From the profile page a signed-in user can
  instead *connect* a provider to their existing account; that path is rejected
  if the provider account is already linked to a different user. The profile
  names a connected account by the address its provider gave at the last
  sign-in, and by its number there when it gave none, or when that sign-in was
  on 1.17.3 or earlier, which did not keep it.
  A first sign-in whose verified email another account already holds makes no
  account: the sign-in page asks the user to sign in to that account,
  then connect the provider from its profile. Where nothing that is on signs
  in to it, the page says to ask the administrator, who
  [connects the provider account](cli.md#letting-a-person-in).
  Where that account never confirmed the email and has nothing else to sign
  in with, the sign-in would remove it, so the sign-in page asks first: the
  account's owner signs in with its password, and *Start a new account*
  goes through the provider once more, removes it and makes a new one.
  A connect from the profile asks the same there, before the owner is asked
  to confirm: *Connect anyway* goes through the provider once more and
  removes that account.
- **Verified emails** — when a provider reports a verified email address,
  Authwall adds it as an email identity on the account (unless the access
  rules leave it out, or another account already owns it). Unverified emails
  are ignored.
- **Access rules** — [`AUTHWALL_ALLOWED_EMAILS` / `AUTHWALL_ALLOWED_DOMAINS` /
  the deny lists](config.md#access-rules) are enforced against those verified
  emails. One a deny list names refuses the sign-in. One outside the allow
  lists is left out: the account never holds it, and it finds no other
  account; the sign-in goes on with the ones that pass, and is refused when
  none does. If any access rule is configured, OAuth sign-in additionally
  requires the provider to report at least one verified email — otherwise
  sign-in fails with *"A verified email is required"*.
- **Disconnect protection** — a provider cannot be disconnected if it is the
  account's only remaining sign-in method. What remains counts only while a
  flow that is on accepts it: another provider that is on, a username or an
  address with the account's password while the password flow takes it, a
  confirmed address with magic links or the password flow on.

## Enabling a provider

Each provider needs three environment variables, all required together:

```
AUTHWALL_<PROVIDER>_CLIENT_ID
AUTHWALL_<PROVIDER>_CLIENT_SECRET
AUTHWALL_<PROVIDER>_REDIRECT_URL
```

- With `AUTHWALL_FLOWS=auto` (the default), a provider turns on automatically
  once all three of its variables are set.
- If only some of the three are set, Authwall refuses to start and names the
  missing ones: left out quietly, the provider would leave the password form
  and its sign-up in its place.
- If `AUTHWALL_FLOWS` names the provider explicitly but the three variables are
  not all set, Authwall refuses to start.

The redirect URL must point back at Authwall's callback route and must exactly
match what you register with the provider:

```
<AUTHWALL_PUBLIC_URL>/auth/<provider>/callback
```

For example, with `AUTHWALL_PUBLIC_URL=https://myapp.test`, Google's redirect
URL is `https://myapp.test/auth/google/callback`. For local development it is
typically `http://localhost:3000/auth/google/callback`.

At the start and once a day Authwall asks each provider that is on whether
it takes the client ID and secret, by the request a sign-in makes, with a
code made up for it. A new secret it refuses stops the start: `Nobody signs
in with Google: it refuses AUTHWALL_GOOGLE_CLIENT_ID and
AUTHWALL_GOOGLE_CLIENT_SECRET: invalid_client: Unauthorized`. A secret that
worked once never does. Replaced since, or its app deleted, it is the same
error in the log and in [Sentry](config.md#sentry), and Authwall starts for
those who sign in another way. The database keeps a SHA-256 hash of each
secret that worked, never the secret.

A secret that works is a line in the log, `[oauth_secret_accepted]`. A
provider that does not answer in five seconds is one too,
`[oauth_secret_unanswered]`: the start goes on, and it is asked again the
next day and at the next start. Microsoft is not asked: it says nothing of a
secret without a code of its own. Its secret expires, on a day
[the portal shows](#microsoft).

---

## Google

- **Console:** Google Cloud Console → APIs & Services → Credentials.
- **Create:** an *OAuth client ID* of type *Web application*.
- **Authorized redirect URI:** `<AUTHWALL_PUBLIC_URL>/auth/google/callback`.
- **Scopes requested:** `openid email profile`.
- **Copy back:** the client ID and client secret.

An email is treated as verified only when Google reports `email_verified` for
it.

```sh
AUTHWALL_GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
AUTHWALL_GOOGLE_CLIENT_SECRET=GOCSPX-...
AUTHWALL_GOOGLE_REDIRECT_URL=https://myapp.test/auth/google/callback
```

## GitHub

- **Console:** GitHub → Settings → Developer settings → OAuth Apps → *New OAuth App*.
- **Authorization callback URL:** `<AUTHWALL_PUBLIC_URL>/auth/github/callback`.
- **Scopes requested:** `user:email`.
- **Copy back:** the client ID, and a generated client secret.

GitHub may report several addresses. Authwall keeps every *verified* address and
adds the primary one first.

```sh
AUTHWALL_GITHUB_CLIENT_ID=Iv1.abcdef1234567890
AUTHWALL_GITHUB_CLIENT_SECRET=ghs_...
AUTHWALL_GITHUB_REDIRECT_URL=https://myapp.test/auth/github/callback
```

## Microsoft

- **Console:** Microsoft Entra admin center → Identity → Applications → App registrations.
- **Create:** a new registration; under *Authentication* add a *Web* platform.
- **Redirect URI:** `<AUTHWALL_PUBLIC_URL>/auth/microsoft/callback`.
- **Client secret:** create one under *Certificates & secrets* and copy the
  secret *value* (not the secret ID). It expires, after 24 months at most:
  set a new one before that day. After it every Microsoft sign-in ends in
  "An error occurred", and [the log](errors.md#finding-a-request) names the
  reason, `AADSTS7000222`.
- **Scopes requested:** `openid email profile`.
- **Optional claim:** under *Token configuration* add the optional claim
  `xms_edov` to the **ID** token (add `email` there too if the portal asks for
  it). Without it every Microsoft account is created with no email address.
- **Keep the registration:** Microsoft gives each one an id of its own for
  the same person. After a move to another, Authwall knows none of the
  Microsoft accounts it knew: whoever has no other way in is refused until
  you [let them in](cli.md#letting-a-person-in).

Authwall uses the `common` authority, so both personal Microsoft accounts and
work/school (Entra) accounts can sign in.

An email is treated as verified only when the ID token Microsoft returns with
the tokens carries `xms_edov: true` — Microsoft's statement that the address's
domain belongs to the account's tenant and that tenant has verified it. The
userinfo `email` on its own is not trusted: Microsoft documents it as mutable
and not for authorization, and on the `common` authority any tenant can put any
address on an account. When the claim is absent or false the account is created
without an email address; the user can add one from the profile and verify it
there. With [access rules](config.md#access-rules) configured such a sign-in is
refused with *"A verified email is required"*. The ID token is taken straight
from the token endpoint over TLS and checked for audience, issuer, tenant,
subject and expiry.

```sh
AUTHWALL_MICROSOFT_CLIENT_ID=00000000-0000-0000-0000-000000000000
AUTHWALL_MICROSOFT_CLIENT_SECRET=...
AUTHWALL_MICROSOFT_REDIRECT_URL=https://myapp.test/auth/microsoft/callback
```

## Facebook

- **Console:** Meta for Developers → My Apps → your app → add the *Facebook Login* product.
- **Valid OAuth Redirect URI:** `<AUTHWALL_PUBLIC_URL>/auth/facebook/callback`
  (Facebook Login → Settings).
- **Scopes requested:** `email`.
- **Copy back:** the App ID and App Secret (Settings → Basic).

Facebook returns an email address only if the user grants the `email`
permission; accounts that decline it, or that have no email on file, sign in
without an email identity.

Facebook never says whether it confirmed the address it returns: no flag comes
with it, as `email_verified` comes from Google. So a new account stores it
pending, never verified, and Authwall mails its own confirmation link with the
welcome, unless `AUTHWALL_CONFIRM_EMAIL` is off; the address counts once that
link is opened. Under an allow list the
sign-in waits at email confirmation until then
([`AUTHWALL_CONFIRM_EMAIL_REQUIRED`](config.md#authwall_confirm_email_required)
resolves to enabled), so that deployment needs a mailer. Connecting a Facebook
account from the profile does not bring its address along.

Facebook adds `#_=_` to the address it sends the user back to, and a browser
keeps a fragment over a redirect. So Authwall sends the user on with a fragment
of its own: the page they asked for opens with a bare `#` after its address, or
with the fragment it was asked for with.

```sh
AUTHWALL_FACEBOOK_CLIENT_ID=1234567890123456
AUTHWALL_FACEBOOK_CLIENT_SECRET=...
AUTHWALL_FACEBOOK_REDIRECT_URL=https://myapp.test/auth/facebook/callback
```

## X (formerly Twitter)

The environment variables keep their `TWITTER` names for compatibility, even
though the product is now called X.

- **Console:** X Developer Portal → Projects & Apps → your app → *User authentication settings*.
- **App type:** *Web App* / *Confidential client* — Authwall authenticates the
  token request with HTTP Basic credentials, which X requires for confidential
  clients.
- **Callback URI:** `<AUTHWALL_PUBLIC_URL>/auth/twitter/callback`.
- **Scopes requested:** `tweet.read users.read users.email`.
- **Copy back:** the OAuth 2.0 Client ID and Client Secret.

The `users.email` scope is what lets Authwall read the account's confirmed
email; without it the user signs in without an email identity.

```sh
AUTHWALL_TWITTER_CLIENT_ID=...
AUTHWALL_TWITTER_CLIENT_SECRET=...
AUTHWALL_TWITTER_REDIRECT_URL=https://myapp.test/auth/twitter/callback
```

## Discord

- **Console:** Discord Developer Portal → Applications → your application → OAuth2.
- **Redirect:** add `<AUTHWALL_PUBLIC_URL>/auth/discord/callback` under *Redirects*.
- **Scopes requested:** `identify email`.
- **Copy back:** the Client ID and Client Secret.

An email is treated as verified only when the Discord account itself is
verified.

```sh
AUTHWALL_DISCORD_CLIENT_ID=1234567890123456789
AUTHWALL_DISCORD_CLIENT_SECRET=...
AUTHWALL_DISCORD_REDIRECT_URL=https://myapp.test/auth/discord/callback
```

---

## Limiting OAuth sign-in to specific users

OAuth registration is open by default — anyone with an account at the provider
can sign in. To restrict access, combine a provider with the
[access rules](config.md#access-rules). For example, allow only two named
addresses to sign in with Google:

```sh
AUTHWALL_ALLOWED_EMAILS=alice@example.com,bob@example.com
```

Because access rules are checked against the provider's *verified* emails, this
also means a provider that reports no verified email cannot be used to sign in
while any access rule is active.

## Troubleshooting

- **Provider not offered on the sign-in page** — none of its three variables
  is set, or `AUTHWALL_FLOWS` leaves it out.
- **"redirect_uri mismatch" from the provider** — the URL registered with the
  provider does not exactly match `AUTHWALL_<PROVIDER>_REDIRECT_URL` (scheme,
  host, port, and path must all match).
- **"Invalid OAuth state"** — the sign-in was not completed in the same browser
  session it started in, a sign-in with any provider was started in the same
  browser after it (only the last one started can finish), or the session
  cookie was lost. Check
  [cookie settings](config.md#session-cookie) when Authwall runs behind another
  proxy.
- **"Ask your administrator to connect this Google account to it"** — the
  account at that address has no other way in that is on: check who the
  person is and [let them in](cli.md#letting-a-person-in).
- **"A verified email is required"** — an access rule is configured but the
  provider returned no verified email for this account.

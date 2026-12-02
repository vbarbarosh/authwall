# Operator's password never goes out in a link

Ann's Authwall sits behind a host that asks for a password, and she
writes it into the public URL:

```
AUTHWALL_PUBLIC_URL=https://ann:S3CRET@auth.example.com
```

## Expected

The start stops: `AUTHWALL_PUBLIC_URL must have no user and no password,
such as https://auth.example.com`, and the password is never printed.
So does a sign-in provider's redirect URL with a user or a password, as
`AUTHWALL_GOOGLE_REDIRECT_URL=https://ann:S3CRET@auth.example.com/auth/google/callback`.
The same URLs without them start.

## Why

Every link Authwall builds is the public URL and a path. The start took
the user and the password, and each mail carried them to its reader:
`https://ann:S3CRET@auth.example.com/auth/password-reset/confirm?token=…`.
A redirect URL goes to the provider and through every user's browser.
A query and a fragment were already refused for the same reason.

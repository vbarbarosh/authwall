# Passwordless Magic-Link Flow

The system authenticates a user by proving control of the email inbox rather than requiring a password.

## Flow

```
Enter email on /auth/magic-link
    ↓
POST /auth/magic-link/request
    ↓
Server makes a link, a code or both (AUTHWALL_MAGIC_LINK)
    ↓
Email sent containing:
    clickable link
    login code
    ↓
"Check your email" (/auth/magic-link/sent), the same for any address
    ↓
Link: GET /auth/magic-link/confirm?token=... shows a button
      → POST /auth/magic-link/confirm/open
Code: typed in the browser that asked
      → POST /auth/magic-link/confirm
    ↓
Token or code verified, and spent
    ↓
User found, or created while sign-up is open
    ↓
Session created
    ↓
Redirect to the return address
```

Opening the link signs nobody in: its page asks first, so a mail scanner
that opens links spends none.

# Access rules that let nobody in stop the start

Ann lets her company in and keeps a contractor's domain out. She copies the
domain into the wrong line:

```
AUTHWALL_ALLOWED_DOMAINS=corp.test
AUTHWALL_DENIED_DOMAINS=corp.test
```

Or she allows `ann+ci@corp.test` beside a denied `ann@corp.test`.

## Expected

The start stops, naming the entries and the deny list that takes them:
`Every allowed entry is also denied (corp.test): nobody can sign in;
take one out of AUTHWALL_DENIED_DOMAINS, or allow another`.
A deny list that leaves an allowed entry open starts as before:
`corp.test` denied beside `corp.test,other.test` allowed,
or `ann@corp.test` allowed beside `corp.test` denied,
since an allowed address wins over a denied domain.

## Why

The start checked each list alone and came up healthy: Bea from
`corp.test` was told "Email domain is not allowed", and so was everyone,
while the start summary listed both rules. The check follows
`authorize_email`'s order: a denied address, as written or without its
`+tag`, then an allowed address, then a denied domain, then an allowed
domain.

# Domain entry that is no domain stops the start

Ann keeps a contractor out, and writes its domain as she would write an
address:

```
AUTHWALL_DENIED_DOMAINS=@evil.test
```

Or she writes `*.evil.test` to take its subdomains too, or two domains
split by `;`, as `evil.test;other.test`. Bea, setting up another copy,
lets her company in as `AUTHWALL_ALLOWED_DOMAINS=https://corp.test`.

## Expected

The start stops, naming the variable and the entry:
`AUTHWALL_DENIED_DOMAINS contains invalid domain: "@evil.test"; write
each domain alone, as corp.test, split by commas`.
Domains written as `evil.test, Other.test`, with spaces or capitals,
start as before, and so do the same entries as a list in
`config/settings.yaml`.

## Why

An entry was kept as written, and no address has the domain
`@evil.test`, `*.evil.test` or `evil.test;other.test`: Bob from
`evil.test` signed in, while the start came up healthy and listed the
rule. Bea's allow list matched nobody, and everyone was told "Email
domain is not allowed". A denied address that is no address stopped the
start already. An entry of the list in `config/settings.yaml` was not
trimmed either, so `" evil.test"` matched nobody.

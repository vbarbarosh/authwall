# A secret in a URL or header setting stays out of the log

Olga's app sits behind Authwall and asks for a password of its own, so
her `AUTHWALL_UPSTREAM_URL` holds one, and a key in its query:
`http://app:<password>@10.0.0.5:8080/hook?key=<key>`. Her database URL
holds a password too. The lines of a start, and of a start refused, go
to the collected log, which more people read than the settings.

## Expected

- An upstream at Authwall's own address is refused by its origin alone:
  "AUTHWALL_UPSTREAM_URL http://127.0.0.1:3000 is Authwall's own
  address, where it listens". The same for an upstream at the public
  URL's origin.
- `AUTHWALL_UNSET_HEADERS=X-Forwarded-User;X-Api-Key=<key>`, a value
  written where names go, is refused by its number:
  "AUTHWALL_UNSET_HEADERS entry 2 must be a header name of letters,
  digits and -, with no value: Header-Name".
- The summary of a start shows the upstream as
  `http://app:***@10.0.0.5:8080/hook?***#***`: the password, the query
  and the fragment as `***`. A user name that stands alone, the way a
  token is written, is `***` too.
- The database line shows `postgres://authwall:***@db:5432/authwall`,
  and a query as `?***`.
- A database URL that does not parse,
  `mysql://root:<password>@db:33O6/…` with a letter in its port, or
  one with a `#` in its password, stops the start, `bin/migrate` and
  `bin/migrate-rollback` alike: "AUTHWALL_DB is not a URL a database
  driver can read: check its host and its port, and write a #, ? or /
  of the password as %23, %3F or %2F, as in
  mysql://user:password@host:3306/database".

## Why

The two refusals printed the upstream URL whole, its password and its
query with it (AW-178). The header check was Node's own: it quoted the
entry and named no setting (AW-179). The database line hid a password
only between `:` and `@`: one in the query was shown, and a URL that
did not parse, one with a mistyped port, was printed as typed (AW-148).
Such a URL then went to the driver: the start asked for the database
thirty times, a second apart, and `bin/migrate` printed Node's own
error, the URL whole in its `input`. With PostgreSQL it asked
`127.0.0.1:5432`, the driver's default, and not the host the URL
names. The summary's upstream line showed a query, a fragment and a
lone user name the same way.

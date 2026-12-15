# Test run stops where NODE_ENV is production

Ben checks Authwall out on the host his team's install is to run on. The
shell there has `NODE_ENV=production`, a mail key, and `AUTHWALL_DB`
naming the install's database, empty, as Authwall has not started on it
yet. He runs `npm test`, or one of its suites.

## Expected

Each suite stops before it reads a setting, with one line and exit code 1:
"Tests do not run where NODE_ENV=production: unset it to run them." The
database stays empty, no port is bound and no browser opens. `Production`,
or ` production ` with spaces, stops it too; any other `NODE_ENV` runs.

## Why

The suites take an empty database as their own: the API suite migrates it
and leaves its `test_database_mark`, and the e2e server seeds `foo:foo`
there. The install's database was taken that way, and Authwall then
refused to start on it, as on any database the suites made. A database
that holds data is refused before a row changes (AW-105), but an empty one
cannot tell an install's from a test run's own; `NODE_ENV=production`
says which host it is.

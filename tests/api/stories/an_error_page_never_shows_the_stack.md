# An error page never shows the stack

Ann's company runs Authwall from a checkout, `bin/run`,
with no `NODE_ENV`: the Docker image sets `production`,
a checkout does not.
A fault on the server meets Ann's request: the sign-in page throws,
or saving the session fails while Authwall answers an error.

## Before

Run on `c509166`: the sign-in page answered 500 with Express's own page,
14 stack frames and Authwall's file paths in it. A failed save
of the session, while a wrong password was answered,
gave 11 frames and the SQL statement, `update sessions set …`.
With `NODE_ENV=production` the page said only "Internal Server Error".

## Expected

Whatever `NODE_ENV` is, the answer is a 500 in plain text,
"An error occurred", with the request's uid once it has one.
The stack goes to the log only: `[error_handler]` for the error,
`[error_handler_failed]` for a failure while answering it.

## Why

A stack names files, modules and queries: a map for whoever probes
the server. The operator has the log, and the uid finds its line.

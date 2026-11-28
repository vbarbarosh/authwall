# Error page never shows the stack

Ann's company runs Authwall from a checkout, `bin/run`,
with no `NODE_ENV`: the Docker image sets `production`,
a checkout does not.
A fault on the server meets Ann's request: the sign-in page throws,
or saving the session fails while Authwall answers an error.

## Expected

Whatever `NODE_ENV` is, the answer is a 500 in plain text,
"An error occurred", with the request's uid once it has one.
The stack goes to the log only: `[error_handler]` for the error,
`[error_handler_failed]` for a failure while answering it.

## Why

A stack names files, modules and queries: a map for whoever probes
the server. The operator has the log, and the uid finds its line.

# A mistyped confirmation setting stops the start

The operator wants sign-ups confirmed by a link alone and writes
`AUTHWALL_CONFIRM_EMAIL=lnik`. Another one turns the sign-in links off
with `AUTHWALL_MAGIC_LINK=no`, and a third sets
`AUTHWALL_MAGIC_LINK=Link`.

## Expected

`lnik` and `no` stop the start, naming the variable, the value and the
values it takes: `auto`, `off`, `disabled`, `link`, `code`,
`link_and_code`. A value of the list in capitals, `Link`, is read as
`link`, as before, and `off` turns confirmation off, as before.

## Why

A value outside the list started Authwall with confirmation, or the
sign-in links, turned off, and a warning among the start's lines: the
operator who asked for a link got sign-ups that confirm nothing, and
learned it from the first stranger in. Every other setting Authwall
cannot read stops the start; these two now do too.

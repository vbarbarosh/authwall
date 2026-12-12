# An older settings file stops the start

Olga runs Authwall with a `config/settings.yaml` of her own: the file of
version 1.16.0 with one number changed, mounted over the image's. She
moves to a newer image and closes registration with
`AUTHWALL_SIGN_UP=0`, as the documentation of that version says. Her
file is older than the variable and has no line that reads it.

## Expected

- Authwall refuses to start: "config/settings.yaml does not read
  AUTHWALL_SIGN_UP: the file is older than this Authwall, or its line
  was replaced. Put the line of this version's file back, or unset the
  variable".
- The same file starts as before while no variable it does not read is
  set; a variable left empty asks for nothing.
- A file whose line was written over with a value, the old line kept
  in a comment, is refused the same way.
- The file of this version reads every variable Authwall knows.

## Why

A variable reaches the configuration through a `${NAME}` of the settings
file, and the start checked only that the name was a known one. With the
older file the variable changed nothing, without a word: registration
stayed open while Olga believed it closed, and `AUTHWALL_COOKIE_NAME`
and `AUTHWALL_SEED_FILE` were dropped the same way (AW-133).

# Email or page file unreadable stops the start

Ann mounts her theme over `design/public_html` and her reworded mails
over `design/emails` from a host folder, a mailer on. The files are
there, but one of them, `spa.html` or `magic-link.txt`, has a mode or an
owner that keeps the image's user, 1000, out.

## Before

Run on `6bb361b`: both checks only asked whether a file exists, so the
start went on and `/auth/health` answered 200. With `spa.html`
unreadable, `/auth/sign-in` answered 500 "An error occurred [req_…]",
and the log said "EACCES: permission denied, open
'…/design/public_html/spa.html'". With a template unreadable, the start
went on the same way.

## Expected

The start stops, before it listens, on a line that names the file, the
user and the folder: "The page folder's spa.html cannot be read by user
1000, which Authwall runs as: /app/design/public_html/spa.html (give it
to that user, or make it readable to it: docs/themes.md)", and "The
email folder has files user 1000, which Authwall runs as, cannot read:
magic-link.txt: /app/design/emails (…)". A missing template and an
unreadable one are named in one line; a missing one alone keeps its
words. Every file readable starts as before.

## Why

A file the user cannot read is as absent as a missing one, but it
passed the check and failed a person instead, on every page or at the
first mail. The fix is on the host, so the line names the user to give
the files to.

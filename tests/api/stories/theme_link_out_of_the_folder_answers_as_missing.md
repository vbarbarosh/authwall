# Theme link out of the folder answers as missing

Ann mounts a theme folder someone else made, and a folder of email
templates with it. Among the files is a link that leads out of the
folder: in the image, `k.txt -> ../../data/secret.key`, the key Authwall
signs its sessions with. Bea, anyone, opens `/auth/k.txt`, or signs up
and reads her welcome mail.

## Expected

A page or an upload whose real path lies outside its folder answers as
a file that is not there: Bea is sent to sign in. A link inside the
folder is still served. A `spa.html` or a template that leads out of its
folder stops the start, naming it: "The page folder's spa.html is a link
that leads out of the folder" or "The email folder has links that lead
out of it: welcome.txt". A template that becomes such a link after the
start is not mailed: the mail fails, and the log names the template.

## Why

`express.static` follows links, and so does a read of a template. A
folder made elsewhere could publish any file the image's user can read,
Authwall's root secret among them, or mail it to whoever signs up. The
real path of each file is compared with the folder's, at the start and
at every request or mail, so a link added later is caught too.

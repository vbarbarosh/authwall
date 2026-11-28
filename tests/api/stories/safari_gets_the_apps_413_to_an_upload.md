# Safari gets the app's 413 to an upload

Ann's app refuses an upload over its limit at once, as nginx does one
over its `client_max_body_size`: it answers `413` "too big" with
`Connection: close`, before reading the upload. Bea, signed in, uploads
a 5 MB photo from Safari; others use Firefox and Chrome.

## Expected

Bea gets the app's `413` "too big" in Safari, Firefox and Chrome, one
upload at a time and ten at once, and her connection stays open for her
next request. The headers of the app's own connection (`Connection`,
`Proxy-Connection`, `Keep-Alive` and the ones `Connection` names) never
reach her; her connection closes when her own request asks so.

## Why

A proxy drops the headers of the connection it received an answer on
(RFC 9110, 7.6.1): the app's connection to Authwall is not Bea's. Her
connection stays as her request asks, and Authwall reads and drops the
rest of a refused upload, for at most Node's five minutes for a request,
as nginx reads on before it closes; Safari then reads the answer.

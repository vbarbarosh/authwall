# Request sent as an idle connection closes is not lost

Ann reads a page of the app for five seconds and presses Save. The app runs on
another machine, and closes a connection nothing came on for five seconds: it
does so just as Authwall sends her form on one. In front of Authwall stands
Ben's load balancer, which keeps its own idle connections for a minute.

## Expected

Ann's form is answered by the app, and so is a page she opens at that moment.
Authwall uses a connection to the app again within half a second; after that
it closes the connection itself, and the next request opens a new one. An
answer the app takes longer for is waited for as before, and so is a stream
that stands still.

A connection from the load balancer that stood idle for longer than five
seconds is still open, and the next request on it is answered: the balancer is
the one that closes it.

## Why

Who closes an idle connection cannot know that a request is on its way. The
request is lost, and nobody sends a form twice. Authwall kept a connection for
as long as the app did, so it was the app that closed it, and Ann got `502
Upstream service unavailable`. The moment is as short as a message's way to
the app and back, some milliseconds at most, so it came now and then, for no
reason anyone could see.

To the proxy in front Authwall is the server, and it closed first, after
Node's five seconds.
